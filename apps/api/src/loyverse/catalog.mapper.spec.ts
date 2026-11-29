import { describe, expect, it } from 'vitest';
import { decimalToCentavos } from '@restaurant/shared';
import {
  buildLiveCatalog,
  collectCatalogVariants,
  hasInlineVariants,
  itemIdFrom,
  parseItemsPage,
} from './catalog.mapper';
import type { CatalogVariant } from './catalog.mapper';

/** Test-account store + real variant UUIDs (never production ids). */
const STORE = '2ff61289-a588-4cad-ad49-07482a99c139';
const OTHER_STORE = '00000000-0000-0000-0000-000000000099';
const REAL_PASTOR = 'f91e9222-9af2-4be0-89fc-2f9534e40f9c';
const REAL_ASADA = '5a9ffa93-07b9-48df-a607-47f1f1d568ea';
const ITEM_ID = '11111111-1111-1111-1111-111111111111';

/** Realistic Loyverse variant shape (REST/Loyverse_API.postman_collection.json). */
function variant(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    variant_id: REAL_PASTOR,
    item_id: ITEM_ID,
    sku: 'TACO-PASTOR',
    reference_variant_id: 'ref-1',
    option1_value: null,
    option2_value: null,
    option3_value: null,
    default_pricing_type: 'FIXED',
    default_price: 35,
    stores: [{ store_id: STORE, pricing_type: 'FIXED', price: 35, available_for_sale: true }],
    deleted_at: null,
    ...overrides,
  };
}

function item(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: ITEM_ID,
    item_name: 'Taco al pastor',
    deleted_at: null,
    variants: [variant()],
    ...overrides,
  };
}

describe('parseItemsPage (GET /items pagination, untrusted payload)', () => {
  it('extracts the items array and the next-page cursor', () => {
    const page = parseItemsPage({ items: [item(), item()], cursor: 'next-token' });
    expect(page.items).toHaveLength(2);
    expect(page.cursor).toBe('next-token');
  });

  it('accepts next_cursor as an alias and treats a missing cursor as the last page', () => {
    expect(parseItemsPage({ items: [item()], next_cursor: 'c2' }).cursor).toBe('c2');
    expect(parseItemsPage({ items: [item()] }).cursor).toBeNull();
    expect(parseItemsPage({ items: [item()], cursor: '' }).cursor).toBeNull();
  });

  it('is defensive against malformed / partial / hostile payloads', () => {
    for (const bad of [null, undefined, [], 'nope', 42, {}, { items: 'nope' }]) {
      expect(parseItemsPage(bad)).toEqual({ items: [], cursor: null });
    }
    // A value-shaped / oversized cursor is rejected (no unbounded loop).
    expect(parseItemsPage({ items: [], cursor: 'x'.repeat(1000) }).cursor).toBeNull();
    expect(parseItemsPage({ items: [], cursor: { nested: 'object' } }).cursor).toBeNull();
  });

  it('bounds the number of items taken from a single page', () => {
    const many = Array.from({ length: 5000 }, () => item());
    expect(parseItemsPage({ items: many }).items.length).toBeLessThanOrEqual(1000);
  });
});

describe('item detail helpers (defensive GET /items/{id} fallback)', () => {
  it('detects inline variants and extracts a bounded item id', () => {
    expect(hasInlineVariants(item())).toBe(true);
    expect(hasInlineVariants(item({ variants: [] }))).toBe(false);
    expect(hasInlineVariants(null)).toBe(false);
    expect(itemIdFrom(item())).toBe(ITEM_ID);
    expect(itemIdFrom({ ...item(), id: 'x'.repeat(500) })).toBeNull();
    expect(itemIdFrom(null)).toBeNull();
  });
});

describe('collectCatalogVariants (store filter, malformed/partial payloads)', () => {
  it('maps a full item to a store-filtered variant with sku/name/options', () => {
    const result = collectCatalogVariants(
      [item({ variants: [variant({ option1_value: 'Grande' })] })],
      STORE,
    );
    expect(result).toEqual([
      {
        variantId: REAL_PASTOR,
        sku: 'TACO-PASTOR',
        itemName: 'Taco al pastor',
        optionValues: ['Grande'],
        price: 35,
      },
    ]);
  });

  it('uses the price for OUR store only (never another store)', () => {
    const v = variant({
      stores: [
        { store_id: OTHER_STORE, price: 999, available_for_sale: true },
        { store_id: STORE, price: 42.5, available_for_sale: true },
      ],
    });
    expect(collectCatalogVariants([item({ variants: [v] })], STORE)[0].price).toBe(42.5);
  });

  it('falls back to default_price when there is no store-specific row', () => {
    const v = variant({ stores: [], default_price: 25, default_pricing_type: 'FIXED' });
    expect(collectCatalogVariants([item({ variants: [v] })], STORE)[0].price).toBe(25);
  });

  it('drops a variant explicitly unavailable for sale and accepts string prices', () => {
    const unavailable = variant({
      stores: [{ store_id: STORE, price: 35, available_for_sale: false }],
    });
    expect(collectCatalogVariants([item({ variants: [unavailable] })], STORE)[0].price).toBeNull();
    const stringPrice = variant({
      stores: [{ store_id: STORE, price: '42.00', available_for_sale: true }],
    });
    expect(collectCatalogVariants([item({ variants: [stringPrice] })], STORE)[0].price).toBe('42.00');
  });

  it('skips deleted items/variants and malformed entries without throwing', () => {
    const result = collectCatalogVariants(
      [
        null,
        'nope',
        item({ deleted_at: '2026-01-01T00:00:00.000Z' }),
        item({ variants: [variant({ deleted_at: '2026-01-01T00:00:00.000Z' })] }),
        item({ variants: [null, 42, variant()] }),
      ],
      STORE,
    );
    expect(result).toHaveLength(1);
    expect(result[0].variantId).toBe(REAL_PASTOR);
  });

  it('unwraps a single-item detail response of the form { item: {...} }', () => {
    expect(collectCatalogVariants([{ item: item() }], STORE)).toHaveLength(1);
  });

  it('bounds variants per item and total variants', () => {
    const many = Array.from({ length: 200 }, (_, i) =>
      variant({ variant_id: REAL_PASTOR, sku: `SKU-${i}` }),
    );
    expect(collectCatalogVariants([item({ variants: many })], STORE).length).toBeLessThanOrEqual(50);
  });
});

describe('buildLiveCatalog (server-owned prices, UUID guard, slugs)', () => {
  const base = (overrides: Partial<CatalogVariant> = {}): CatalogVariant => ({
    variantId: REAL_PASTOR,
    sku: 'TACO-PASTOR',
    itemName: 'Taco al pastor',
    optionValues: [],
    price: 35,
    ...overrides,
  });

  it('builds a slug from sku, converts the decimal price to integer centavos, maps the UUID', () => {
    const live = buildLiveCatalog([base()]);
    expect(live.entries).toEqual([
      { menuItemId: 'taco-pastor', itemName: 'Taco al pastor', unitPriceCentavos: 3500 },
    ]);
    expect(live.variantIds).toEqual({ 'taco-pastor': REAL_PASTOR });
    for (const entry of live.entries) {
      expect(Number.isInteger(entry.unitPriceCentavos)).toBe(true);
    }
  });

  it('uses the single shared money helper (half-up rounding on the 3rd decimal)', () => {
    expect(buildLiveCatalog([base({ price: '42.505' })]).entries[0].unitPriceCentavos).toBe(
      decimalToCentavos('42.505'),
    );
    expect(buildLiveCatalog([base({ price: 95.5 })]).entries[0].unitPriceCentavos).toBe(9550);
  });

  it('appends option values to the display name and slugifies accents from item_name', () => {
    const live = buildLiveCatalog([
      base({ sku: null, itemName: 'Taco al pastor', optionValues: ['Grande'] }),
    ]);
    expect(live.entries[0].menuItemId).toBe('taco-al-pastor-grande');
    expect(live.entries[0].itemName).toBe('Taco al pastor Grande');
  });

  it('NEVER emits a non-UUID variant id (the POST /receipts 400 regression)', () => {
    const live = buildLiveCatalog([
      base({ variantId: 'variant-taco-pastor' }),
      base({ variantId: 'not-a-uuid' }),
      base(), // real UUID
    ]);
    expect(live.entries).toHaveLength(1);
    expect(live.variantIds['taco-pastor']).toBe(REAL_PASTOR);
    for (const id of Object.values(live.variantIds)) {
      expect(id).toMatch(/^[0-9a-f-]{36}$/i);
    }
  });

  it('skips variants with no usable / invalid / non-positive price', () => {
    for (const price of [null, undefined, 'not-a-number', -1, 0, 'Infinity']) {
      expect(buildLiveCatalog([base({ price: price as string | number | null })]).entries).toHaveLength(0);
    }
  });

  it('de-duplicates colliding slugs with a bounded suffix', () => {
    const live = buildLiveCatalog([
      base({ variantId: REAL_PASTOR }),
      base({ variantId: REAL_ASADA }),
      base({ variantId: '22222222-2222-2222-2222-222222222222' }),
    ]);
    expect(live.entries.map((e) => e.menuItemId)).toEqual([
      'taco-pastor',
      'taco-pastor-2',
      'taco-pastor-3',
    ]);
    expect(new Set(Object.values(live.variantIds)).size).toBe(3);
  });

  it('is empty for an empty catalog', () => {
    expect(buildLiveCatalog([])).toEqual({ entries: [], variantIds: {} });
  });

  it('full pipeline: a live GET /items page becomes a server-owned live catalog', () => {
    const payload = {
      items: [
        item(),
        item({
          id: '22222222-2222-2222-2222-222222222222',
          item_name: 'Taco de asada',
          variants: [
            variant({
              variant_id: REAL_ASADA,
              sku: 'taco-asada',
              stores: [{ store_id: STORE, price: 42, available_for_sale: true }],
            }),
          ],
        }),
      ],
      cursor: null,
    };
    const page = parseItemsPage(payload);
    const live = buildLiveCatalog(collectCatalogVariants(page.items, STORE));
    expect(live.entries.map((e) => [e.menuItemId, e.unitPriceCentavos])).toEqual([
      ['taco-pastor', 3500],
      ['taco-asada', 4200],
    ]);
    expect(live.variantIds['taco-pastor']).toBe(REAL_PASTOR);
    expect(live.variantIds['taco-asada']).toBe(REAL_ASADA);
  });
});
