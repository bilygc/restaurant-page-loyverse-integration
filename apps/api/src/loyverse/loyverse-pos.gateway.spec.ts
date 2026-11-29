import { describe, expect, it } from 'vitest';
import { PosGatewayError } from '../common/errors';
import { FakeClock } from '../common/clock';
import { FakeHttpClient, makeConfig } from '../testing/fakes';
import { LoyversePosGateway } from './loyverse-pos.gateway';

/** Test-account store + real variant UUIDs (never production ids). */
const STORE = '2ff61289-a588-4cad-ad49-07482a99c139';
const OTHER_STORE = '00000000-0000-0000-0000-000000000099';
const REAL_PASTOR = 'f91e9222-9af2-4be0-89fc-2f9534e40f9c';

const variant = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  variant_id: REAL_PASTOR,
  sku: 'taco-pastor',
  default_price: 35,
  stores: [{ store_id: STORE, pricing_type: 'FIXED', price: 35, available_for_sale: true }],
  deleted_at: null,
  ...overrides,
});

const item = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: '11111111-1111-1111-1111-111111111111',
  item_name: 'Taco al pastor',
  deleted_at: null,
  variants: [variant()],
  ...overrides,
});

const setup = (config = makeConfig()) => {
  const http = new FakeHttpClient();
  const clock = new FakeClock(0);
  const gateway = new LoyversePosGateway(http, config, clock);
  return { http, clock, gateway };
};

const input = () => ({
  storeId: 'store-1',
  orderId: 'order-1',
  source: 'restaurant-web',
  diningOption: 'mesa 4',
  note: null,
  lineItems: [{ variantId: 'v1', quantity: 2 }],
  paymentTypeId: 'pay-1',
  totalCentavos: 15000,
});

/**
 * SPLIT-SCREEN (2026-11-22): POS ingestion is disabled. The gateway is now
 * OUTBOX-ONLY (createReceipt / findReceiptByOrder); the ingest-only GET cases
 * (getReceipt canonical fetch, listReceipts poller + pagination) were dropped
 * with that code. Boundary failure translation and rate limiting stay.
 */
describe('LoyversePosGateway (outbound boundary, outbox-only)', () => {
  it('POST /receipts and returns the receipt number', async () => {
    const { http, gateway } = setup();
    http.postHandler = async () => ({ receipt_number: 'R-100' });
    expect(await gateway.createReceipt(input())).toEqual({ receiptNumber: 'R-100' });
    expect(http.posts[0].path).toBe('/receipts');
    // The outbound body must carry a numeric money_amount, never a string amount.
    expect(http.posts[0].body).toMatchObject({
      store_id: 'store-1',
      // The writable order field must be the <=20-char ref (a full UUID 400s).
      order: 'order1',
      payments: [{ payment_type_id: 'pay-1', money_amount: 150 }],
    });
    const posted = http.posts[0].body as { payments: Array<Record<string, unknown>> };
    expect(posted.payments[0]).not.toHaveProperty('amount');
  });

  it('GET /receipts?order=<truncated ref> reconciliation before retry', async () => {
    const { http, gateway } = setup();
    const uuid = 'ac341acd-d095-44a2-a0ac-6a3a120b6e49';
    http.getHandler = async () => ({ receipts: [{ receipt_number: 'R-77' }] });
    expect(await gateway.findReceiptByOrder(uuid)).toEqual({ receiptNumber: 'R-77' });
    // The GET must use the SAME <=20-char, hyphen-free ref that POST writes.
    expect(http.gets[0].params).toEqual({ order: 'ac341acdd09544a2a0ac' });
  });

  it('returns null and tries the full-id fallback when no receipt exists', async () => {
    const { http, gateway } = setup();
    http.getHandler = async () => ({ receipts: [] });
    expect(await gateway.findReceiptByOrder('order-2')).toBeNull();
    expect(http.gets.map((g) => g.params)).toEqual([
      { order: 'order2' }, // truncated ref first
      { order: 'order-2' }, // full id fallback (backward compat)
    ]);
  });

  it('finds a legacy receipt written with the full (untruncated) order id', async () => {
    const { http, gateway } = setup();
    http.getHandler = async (_path, params) =>
      params?.order === 'diag-1' ? { receipts: [{ receipt_number: 'R-DIAG' }] } : { receipts: [] };
    expect(await gateway.findReceiptByOrder('diag-1')).toEqual({ receiptNumber: 'R-DIAG' });
    expect(http.gets.map((g) => g.params)).toEqual([
      { order: 'diag1' },
      { order: 'diag-1' },
    ]);
  });

  it('does not issue a duplicate GET when truncation leaves the id unchanged', async () => {
    const { http, gateway } = setup();
    http.getHandler = async () => ({ receipts: [] });
    expect(await gateway.findReceiptByOrder('simple')).toBeNull();
    expect(http.gets).toHaveLength(1);
  });

  it('translates a findReceiptByOrder network failure into a typed error (no raw leak)', async () => {
    const { http, gateway } = setup();
    http.getHandler = async () => {
      throw new Error('socket hang up');
    };
    try {
      await gateway.findReceiptByOrder('order-1');
      throw new Error('expected rejection');
    } catch (err) {
      expect(err).toBeInstanceOf(PosGatewayError);
      expect((err as PosGatewayError).kind).toBe('unavailable');
      expect((err as Error).message).not.toContain('socket hang up');
    }
  });

  describe('boundary failure translation (never a raw error leaks)', () => {
    const errorCases: Array<[string, unknown, string]> = [
      ['401 auth', { response: { status: 401 } }, 'auth'],
      ['429 rate limit', { response: { status: 429 } }, 'rate_limit'],
      ['500 server', { response: { status: 503 } }, 'unavailable'],
      ['timeout', { code: 'ECONNABORTED' }, 'unavailable'],
      ['network drop', new Error('socket hang up'), 'unavailable'],
      ['400 invalid', { response: { status: 400 } }, 'invalid_request'],
    ];
    for (const [label, thrown, kind] of errorCases) {
      it(`translates ${label} into a typed, retryable PosGatewayError`, async () => {
        const { http, gateway } = setup();
        http.postHandler = async () => {
          throw thrown;
        };
        try {
          await gateway.createReceipt(input());
          throw new Error('expected rejection');
        } catch (err) {
          expect(err).toBeInstanceOf(PosGatewayError);
          expect((err as PosGatewayError).kind).toBe(kind);
          expect((err as PosGatewayError).retryable).toBe(true);
          expect((err as Error).message).not.toContain('sk_live');
          expect((err as Error).message).not.toContain('socket hang up');
        }
      });
    }
  });

  it('honours the 300/300s budget by refusing an over-limit call (rate_limit)', async () => {
    const { http, gateway } = setup(
      makeConfig({ loyverseRateLimit: 2, loyverseRateWindowMs: 300000 }),
    );
    http.postHandler = async () => ({ receipt_number: 'R-1' });
    await gateway.createReceipt(input());
    await gateway.createReceipt(input());
    await expect(gateway.createReceipt(input())).rejects.toMatchObject({ kind: 'rate_limit' });
  });
});

/**
 * Boot-time catalog sync (read-only GET boundary). The local Postman collection
 * shows GET /items returns { items: [...], cursor }, with each item's variants
 * inline; GET /items/{id} is a defensive fallback for items lacking variants.
 */
describe('LoyversePosGateway.fetchCatalog (GET /items, read-only)', () => {
  it('paginates GET /items?limit=250 by cursor and returns store-filtered variants', async () => {
    const { http, gateway } = setup(makeConfig({ loyverseStoreId: STORE }));
    let page = 0;
    http.getHandler = async () => {
      if (page++ === 0) return { items: [item()], cursor: 'page-2' };
      return { items: [item({ item_name: 'Refresco' })], cursor: null };
    };
    const result = await gateway.fetchCatalog();
    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({ variantId: REAL_PASTOR, price: 35 });
    expect(http.gets.map((g) => g.path)).toEqual(['/items', '/items']);
    expect(http.gets[0].params).toEqual({ limit: 250 });
    expect(http.gets[1].params).toEqual({ limit: 250, cursor: 'page-2' });
  });

  it('filters the price to config.loyverseStoreId (never another store)', async () => {
    const { http, gateway } = setup(makeConfig({ loyverseStoreId: STORE }));
    http.getHandler = async () => ({
      items: [
        item({
          variants: [
            variant({
              stores: [
                { store_id: OTHER_STORE, price: 999, available_for_sale: true },
                { store_id: STORE, price: 42.5, available_for_sale: true },
              ],
            }),
          ],
        }),
      ],
      cursor: null,
    });
    expect((await gateway.fetchCatalog())[0].price).toBe(42.5);
  });

  it('falls back to GET /items/{id} for an item without inline variants', async () => {
    const { http, gateway } = setup(makeConfig({ loyverseStoreId: STORE }));
    http.getHandler = async (path) => {
      if (path === '/items') {
        return { items: [{ id: 'item-42', item_name: 'Taco' }], cursor: null };
      }
      return item({ id: 'item-42', variants: [variant()] });
    };
    const result = await gateway.fetchCatalog();
    expect(result).toHaveLength(1);
    expect(http.gets.map((g) => g.path)).toEqual(['/items', '/items/item-42']);
  });

  it('caps pagination so a hostile/looping cursor cannot hang boot', async () => {
    const { http, gateway } = setup(makeConfig({ loyverseStoreId: STORE }));
    http.getHandler = async () => ({ items: [item()], cursor: 'same-forever' });
    const result = await gateway.fetchCatalog();
    expect(result.length).toBeGreaterThan(0);
    expect(http.gets.length).toBeLessThanOrEqual(20);
  });

  describe('boundary failure translation (never a raw error leaks)', () => {
    const errorCases: Array<[string, unknown, string]> = [
      ['401 auth', { response: { status: 401 } }, 'auth'],
      ['429 rate limit', { response: { status: 429 } }, 'rate_limit'],
      ['500 server', { response: { status: 503 } }, 'unavailable'],
      ['timeout', { code: 'ECONNABORTED' }, 'unavailable'],
      ['network drop', new Error('socket hang up'), 'unavailable'],
      ['400 invalid', { response: { status: 400 } }, 'invalid_request'],
    ];
    for (const [label, thrown, kind] of errorCases) {
      it(`translates ${label} into a typed, retryable PosGatewayError`, async () => {
        const { http, gateway } = setup(makeConfig({ loyverseStoreId: STORE }));
        http.getHandler = async () => {
          throw thrown;
        };
        try {
          await gateway.fetchCatalog();
          throw new Error('expected rejection');
        } catch (err) {
          expect(err).toBeInstanceOf(PosGatewayError);
          expect((err as PosGatewayError).kind).toBe(kind);
          expect((err as PosGatewayError).retryable).toBe(true);
          expect((err as Error).message).not.toContain('socket hang up');
        }
      });
    }
  });

  it('respects the shared 300/300s limiter across catalog pages', async () => {
    const { http, gateway } = setup(
      makeConfig({ loyverseStoreId: STORE, loyverseRateLimit: 1, loyverseRateWindowMs: 300000 }),
    );
    http.getHandler = async () => ({ items: [item()], cursor: 'page-2' });
    await expect(gateway.fetchCatalog()).rejects.toMatchObject({ kind: 'rate_limit' });
  });
});
