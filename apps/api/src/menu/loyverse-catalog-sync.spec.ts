import { Logger } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { isUuid } from '../common/util';
import { FakePosGateway, InMemoryDatabase, makeConfig } from '../testing/fakes';
import type { CatalogVariant } from '../loyverse/catalog.mapper';
import { resolveBootPricelist } from './loyverse-catalog-sync';

/** Test-account UUIDs (never production ids). */
const REAL_PASTOR = 'f91e9222-9af2-4be0-89fc-2f9534e40f9c';
const REAL_ASADA = '5a9ffa93-07b9-48df-a607-47f1f1d568ea';
const STORE = '2ff61289-a588-4cad-ad49-07482a99c139';

/** A live, store-filtered catalog as returned by PosGateway.fetchCatalog(). */
const LIVE_VARIANTS: CatalogVariant[] = [
  {
    variantId: REAL_PASTOR,
    sku: 'taco-pastor',
    itemName: 'Taco al pastor',
    optionValues: [],
    price: 35,
  },
  {
    variantId: REAL_ASADA,
    sku: 'taco-asada',
    itemName: 'Taco de asada',
    optionValues: [],
    price: 42,
  },
];

const setup = (overrides: Partial<ReturnType<typeof makeConfig>> = {}) => {
  const db = new InMemoryDatabase();
  const pos = new FakePosGateway();
  const config = makeConfig({ loyverseSyncOnBoot: true, loyverseStoreId: STORE, ...overrides });
  return { db, pos, config };
};

describe('resolveBootPricelist (boot-time live Loyverse catalog sync)', () => {
  it('builds the pricelist from LIVE items: real UUIDs + live integer-centavos prices', async () => {
    const { db, pos, config } = setup();
    pos.catalogResult = LIVE_VARIANTS;
    const list = await resolveBootPricelist(pos, db, config);

    expect(pos.catalogCallCount).toBe(1);
    const ids = list.all().map((i) => i.menuItemId);
    expect(ids).toEqual(['taco-pastor', 'taco-asada']);
    expect(list.get('taco-pastor')).toMatchObject({
      loyverseVariantId: REAL_PASTOR,
      unitPriceCentavos: 3500, // 35.00 MXN from Loyverse, converted via decimalToCentavos
    });
    expect(list.get('taco-asada')?.unitPriceCentavos).toBe(4200);
    for (const item of list.all()) {
      expect(isUuid(item.loyverseVariantId)).toBe(true);
      expect(Number.isInteger(item.unitPriceCentavos)).toBe(true);
    }
  });

  it('upserts the resolved menu_item_id -> real variant UUID into the DB', async () => {
    const { db, pos, config } = setup();
    pos.catalogResult = LIVE_VARIANTS;
    await resolveBootPricelist(pos, db, config);
    expect(db.loyverseItemMappings).toEqual(
      expect.arrayContaining([
        { menuItemId: 'taco-pastor', loyverseVariantId: REAL_PASTOR },
        { menuItemId: 'taco-asada', loyverseVariantId: REAL_ASADA },
      ]),
    );
  });

  it('prices are server-owned from live data: a stale static price is NOT used', async () => {
    const { db, pos, config } = setup();
    pos.catalogResult = [
      { ...LIVE_VARIANTS[0], price: 99.99 }, // live price differs from the 3500 static placeholder
    ];
    const list = await resolveBootPricelist(pos, db, config);
    expect(list.get('taco-pastor')?.unitPriceCentavos).toBe(9999);
  });

  describe('Loyverse unreachable / unusable -> DB -> env -> placeholders (never throws)', () => {
    it('falls back to the static catalog + DB/env/placeholder UUIDs on a POS boundary failure', async () => {
      const { db, pos, config } = setup();
      pos.throwOn.catalog = new Error('ECONNREFUSED api.loyverse.com');
      const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
      const list = await resolveBootPricelist(pos, db, config);

      expect(list.all().map((i) => [i.menuItemId, i.unitPriceCentavos])).toEqual([
        ['taco-pastor', 3500],
        ['taco-asada', 4200],
        ['refresco', 2500],
      ]);
      for (const item of list.all()) expect(isUuid(item.loyverseVariantId)).toBe(true);
      expect(warn).toHaveBeenCalled();
      // Names-only: no host / id / value leaks into the warn message.
      const message = String(warn.mock.calls.flat().join(' '));
      expect(message).not.toContain('api.loyverse.com');
      expect(message).not.toContain('ECONNREFUSED');
      warn.mockRestore();
    });

    it('does NOT throw a raw error out to its caller (handles unknown failures)', async () => {
      const { db, pos, config } = setup();
      pos.throwOn.catalog = { response: { status: 429 } };
      vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
      await expect(resolveBootPricelist(pos, db, config)).resolves.toBeDefined();
      vi.restoreAllMocks();
    });

    it('falls back when Loyverse returns no usable variants (empty catalog)', async () => {
      const { db, pos, config } = setup();
      pos.catalogResult = [];
      vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
      const list = await resolveBootPricelist(pos, db, config);
      expect(list.all()).toHaveLength(3); // static fallback
      expect(list.get('taco-pastor')?.unitPriceCentavos).toBe(3500);
      vi.restoreAllMocks();
    });

    it('skips the network entirely when LOYVERSE_SYNC_ON_BOOT is false', async () => {
      const { db, pos, config } = setup({ loyverseSyncOnBoot: false });
      const list = await resolveBootPricelist(pos, db, config);
      expect(pos.catalogCallCount).toBe(0);
      expect(list.all()).toHaveLength(3);
    });
  });

  it('a DB upsert failure never discards a good live catalog (boundary-safe)', async () => {
    const { db, pos, config } = setup();
    pos.catalogResult = LIVE_VARIANTS;
    db.failMode = true;
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
    const list = await resolveBootPricelist(pos, db, config);
    expect(list.get('taco-pastor')?.loyverseVariantId).toBe(REAL_PASTOR);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
