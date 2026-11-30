import { describe, expect, it } from 'vitest';
import { RESTAURANT_WEB_SOURCE } from '@restaurant/shared';
import { PosGatewayError } from '../common/errors';
import {
  MAX_RECEIPT_NOTE_LENGTH,
  ORDER_REF_MAX_LENGTH,
  buildDiningOptionNote,
  buildReceiptCreatePayload,
  normalizeReceipt,
  toOrderRef,
} from './receipt.mapper';

describe('buildReceiptCreatePayload (H1 / H5)', () => {
  const makeInput = (totalCentavos = 15000) => ({
    storeId: 'store-1',
    orderId: 'our-order-id',
    source: RESTAURANT_WEB_SOURCE,
    diningOption: 'mesa 4',
    note: 'sin cebolla',
    lineItems: [
      { variantId: 'v1', quantity: 2 },
      { variantId: 'v2', quantity: 1 },
    ],
    paymentTypeId: 'pay-1',
    totalCentavos,
  });

  it('builds store_id, writable order, source, single payment, variant+quantity lines', () => {
    const body = buildReceiptCreatePayload(makeInput());
    expect(body.store_id).toBe('store-1');
    expect(body.order).toBe('ourorderid'); // toOrderRef strips the hyphens
    expect(body.source).toBe('restaurant-web');
    // dining_option is not writable -> carried in note (workaround)
    expect(body.note).toContain('dining_option: mesa 4');
    expect(body.note).toContain('sin cebolla');
    expect(body.line_items).toEqual([
      { variant_id: 'v1', quantity: 2 },
      { variant_id: 'v2', quantity: 1 },
    ]);
    // Loyverse POST /receipts requires a NUMERIC `money_amount`, not a string `amount`.
    expect(body.payments).toEqual([{ payment_type_id: 'pay-1', money_amount: 150 }]);
  });

  it('truncates a 36-char UUID orderId to a <=20-char, hyphen-free order ref', () => {
    const uuid = 'ac341acd-d095-44a2-a0ac-6a3a120b6e49';
    const body = buildReceiptCreatePayload({ ...makeInput(), orderId: uuid });
    expect(body.order).toBe('ac341acdd09544a2a0ac');
    expect(body.order.length).toBeLessThanOrEqual(ORDER_REF_MAX_LENGTH);
    expect(body.order).not.toContain('-');
    // money_amount must stay numeric (do not regress the earlier fix).
    expect(body.payments[0].money_amount).toBe(150);
  });

  it('converts totalCentavos to numeric MXN money_amount (never a string amount)', () => {
    const amountOf = (totalCentavos: number) =>
      buildReceiptCreatePayload(makeInput(totalCentavos)).payments[0].money_amount;
    expect(amountOf(15000)).toBe(150);
    expect(amountOf(9550)).toBe(95.5);
    expect(amountOf(1)).toBe(0.01);
    expect(amountOf(0)).toBe(0);
    expect(typeof amountOf(15000)).toBe('number');
    // The old string `amount` field caused a persistent 400 INVALID_VALUE_TYPE.
    expect(buildReceiptCreatePayload(makeInput()).payments[0]).not.toHaveProperty('amount');
  });

  it('sanitizes/bounds untrusted note text', () => {
    const note = buildDiningOptionNote('mesa\u00001', 'x'.repeat(1000));
    expect(note.length).toBeLessThanOrEqual(MAX_RECEIPT_NOTE_LENGTH);
    expect(note).not.toContain('\u0000');
    expect(buildDiningOptionNote(null, null)).toBe('');
  });
});

describe('toOrderRef (Loyverse 20-char writable order limit)', () => {
  const uuid = 'ac341acd-d095-44a2-a0ac-6a3a120b6e49';

  it('turns a 36-char UUID into a <=20-char, hyphen-free, deterministic ref', () => {
    const ref = toOrderRef(uuid);
    expect(ref).toBe('ac341acdd09544a2a0ac');
    expect(ref.length).toBeLessThanOrEqual(ORDER_REF_MAX_LENGTH);
    expect(ref).not.toContain('-');
    expect(toOrderRef(uuid)).toBe(ref); // pure / deterministic
  });

  it('caps an arbitrarily long id at 20 chars', () => {
    expect(toOrderRef('x'.repeat(100)).length).toBe(ORDER_REF_MAX_LENGTH);
  });

  it('strips hyphens from short ids (e.g. legacy diag-1 / test-1)', () => {
    expect(toOrderRef('diag-1')).toBe('diag1');
    expect(toOrderRef('test-1')).toBe('test1');
  });

  it('leaves a short, hyphen-free id unchanged (no truncation needed)', () => {
    expect(toOrderRef('diag1')).toBe('diag1');
  });

  it('never throws on non-string / empty input (mapping stays total)', () => {
    expect(() => toOrderRef(undefined as unknown as string)).not.toThrow();
    expect(toOrderRef(undefined as unknown as string)).toBe('');
    expect(toOrderRef('')).toBe('');
  });
});

describe('normalizeReceipt (canonical GET, untrusted shapes)', () => {
  it('normalizes a full receipt and recomputes total via the money helper', () => {
    const r = normalizeReceipt({
      receipt_number: 'R-1',
      source: 'pos',
      order: 'POS-9',
      created_at: '2026-11-15T12:00:00.000Z',
      line_items: [
        { variant_id: 'v1', quantity: 2, price: '42.00', item_name: 'Taco', note: 'sin cebolla' },
      ],
    });
    expect(r.receiptNumber).toBe('R-1');
    expect(r.order).toBe('POS-9');
    expect(r.lineItems[0].unitPriceCentavos).toBe(4200);
    expect(r.totalCentavos).toBe(8400);
  });

  it('accepts number prices and alternate field names', () => {
    const r = normalizeReceipt({
      receiptNumber: 'R-2',
      lineItems: [{ variantId: 'v', qty: 1, unit_price: 0.1 }],
    });
    expect(r.lineItems[0].unitPriceCentavos).toBe(10);
    expect(r.totalCentavos).toBe(10);
  });

  it('is defensive for partial / malformed payloads', () => {
    expect(normalizeReceipt({ receipt_number: 'R-3' }).totalCentavos).toBe(0);
    expect(normalizeReceipt({ receipt_number: 'R-4', line_items: 'nope' }).lineItems).toEqual([]);
    expect(
      normalizeReceipt({ receipt_number: 'R-5', line_items: [null, { quantity: 1 }] }).lineItems,
    ).toHaveLength(1);
    expect(() => normalizeReceipt(null)).toThrow(PosGatewayError);
    expect(() => normalizeReceipt({})).toThrow(PosGatewayError);
  });
});
