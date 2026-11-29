import { Logger } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { isUuid } from '../common/util';
import { InMemoryDatabase, makeConfig } from '../testing/fakes';
import type { MenuCatalogEntry } from './menu-pricelist';
import {
  FALLBACK_VARIANT_IDS,
  SERVER_MENU_CATALOG,
  StaticMenuPricelist,
  resolveMenuVariantIds,
} from './menu-pricelist';

/** Realistic test-account UUIDs (never production ids). */
const REAL_PASTOR = 'f91e9222-9af2-4be0-89fc-2f9534e40f9c';
const REAL_ASADA = '2ff61289-a588-4cad-ad49-07482a99c139';
const REAL_REFRESCO = '5a9ffa93-07b9-48df-a607-47f1f1d568ea';

describe('StaticMenuPricelist (server-owned prices, resolved variant UUIDs)', () => {
  it('keeps server-owned prices in integer centavos and never ships a non-UUID id', () => {
    const list = new StaticMenuPricelist();
    expect(SERVER_MENU_CATALOG).toHaveLength(3);
    expect(list.all().map((i) => [i.menuItemId, i.unitPriceCentavos])).toEqual([
      ['taco-pastor', 3500],
      ['taco-asada', 4200],
      ['refresco', 2500],
    ]);
    for (const item of list.all()) {
      expect(Number.isInteger(item.unitPriceCentavos)).toBe(true);
      // The regression: 'variant-taco-pastor'-style strings caused 400 INVALID_VALUE_TYPE.
      expect(isUuid(item.loyverseVariantId)).toBe(true);
      expect(item.loyverseVariantId).not.toContain('variant-');
    }
    expect(list.get('not-on-menu')).toBeUndefined();
  });

  it('uses a resolved variant-id map (DB/env) and still returns UUIDs for the rest', () => {
    const list = new StaticMenuPricelist({ 'taco-pastor': REAL_PASTOR });
    expect(list.get('taco-pastor')?.loyverseVariantId).toBe(REAL_PASTOR);
    expect(list.get('taco-pastor')?.unitPriceCentavos).toBe(3500); // price never from the map
    expect(isUuid(list.get('taco-asada')?.loyverseVariantId)).toBe(true);
  });

  it('builds from a LIVE catalog (real names/prices/UUIDs), still integer centavos', () => {
    const live: MenuCatalogEntry[] = [
      { menuItemId: 'taco-pastor', itemName: 'Taco al pastor', unitPriceCentavos: 3500 },
      { menuItemId: 'taco-asada', itemName: 'Taco de asada', unitPriceCentavos: 4200 },
      { menuItemId: 'refresco', itemName: 'Refresco', unitPriceCentavos: 2500 },
    ];
    const list = new StaticMenuPricelist(
      {
        'taco-pastor': REAL_PASTOR,
        'taco-asada': REAL_ASADA,
        refresco: REAL_REFRESCO,
      },
      live,
    );
    expect(list.all()).toHaveLength(3);
    expect(list.get('taco-pastor')?.loyverseVariantId).toBe(REAL_PASTOR);
    expect(list.get('refresco')?.unitPriceCentavos).toBe(2500);
    for (const item of list.all()) {
      expect(isUuid(item.loyverseVariantId)).toBe(true);
      expect(Number.isInteger(item.unitPriceCentavos)).toBe(true);
    }
    // The static hardcoded catalog is untouched (fallback source of truth).
    expect(SERVER_MENU_CATALOG).toHaveLength(3);
  });

  it('NEVER exposes a non-UUID variant id even when the map is poisoned', () => {
    const list = new StaticMenuPricelist({ 'taco-pastor': 'variant-taco-pastor' });
    // Falls back to the UUID-shaped placeholder, never the dummy string.
    expect(list.get('taco-pastor')?.loyverseVariantId).toBe(FALLBACK_VARIANT_IDS['taco-pastor']);
    expect(isUuid(list.get('taco-pastor')?.loyverseVariantId)).toBe(true);
    expect(list.get('taco-pastor')?.loyverseVariantId).not.toContain('variant-');
  });
});

describe('resolveMenuVariantIds (DB-backed, env fallback, boundary-safe)', () => {
  it('prefers DB loyverse_item_mappings over env and placeholders', async () => {
    const db = new InMemoryDatabase();
    db.loyverseItemMappings = [
      { menuItemId: 'taco-pastor', loyverseVariantId: REAL_PASTOR },
      { menuItemId: 'taco-asada', loyverseVariantId: REAL_ASADA },
    ];
    const ids = await resolveMenuVariantIds(
      db,
      makeConfig({ loyverseVariantIds: { 'taco-pastor': 'ignored-env-value' } }),
    );
    expect(ids['taco-pastor']).toBe(REAL_PASTOR); // DB wins
    expect(ids['taco-asada']).toBe(REAL_ASADA);
    expect(isUuid(ids['refresco'])).toBe(true); // placeholder fallback
  });

  it('uses env-configured UUIDs when the DB has no mapping', async () => {
    const db = new InMemoryDatabase();
    db.loyverseItemMappings = [];
    const ids = await resolveMenuVariantIds(
      db,
      makeConfig({ loyverseVariantIds: { refresco: REAL_REFRESCO } }),
    );
    expect(ids['refresco']).toBe(REAL_REFRESCO);
    expect(ids['taco-pastor']).toBe(FALLBACK_VARIANT_IDS['taco-pastor']);
  });

  it('never lets a non-UUID value reach the receipt payload', async () => {
    const db = new InMemoryDatabase();
    db.loyverseItemMappings = [
      { menuItemId: 'taco-pastor', loyverseVariantId: 'variant-taco-pastor' },
    ];
    const ids = await resolveMenuVariantIds(
      db,
      makeConfig({
        loyverseVariantIds: { 'taco-asada': 'not-a-uuid', refresco: REAL_REFRESCO },
      }),
    );
    expect(ids['taco-pastor']).toBe(FALLBACK_VARIANT_IDS['taco-pastor']);
    expect(ids['taco-asada']).toBe(FALLBACK_VARIANT_IDS['taco-asada']);
    expect(ids['refresco']).toBe(REAL_REFRESCO);
    for (const id of Object.values(ids)) expect(isUuid(id)).toBe(true);
  });

  it('does NOT throw a raw error when the DB read fails; falls back to env/defaults', async () => {
    const db = new InMemoryDatabase();
    db.failMode = true; // getLoyverseItemMappings throws a typed DatabaseError
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
    await expect(
      resolveMenuVariantIds(db, makeConfig({ loyverseVariantIds: { 'taco-pastor': REAL_PASTOR } })),
    ).resolves.toMatchObject({ 'taco-pastor': REAL_PASTOR });
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('warns with names only (no ids/values) when it must rely on placeholders', async () => {
    const db = new InMemoryDatabase();
    db.loyverseItemMappings = [];
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
    const ids = await resolveMenuVariantIds(db, makeConfig());
    expect(warn).toHaveBeenCalled();
    const message = String(warn.mock.calls[0]?.[0] ?? '');
    for (const id of Object.values(ids)) expect(message).not.toContain(id);
    warn.mockRestore();
  });
});
