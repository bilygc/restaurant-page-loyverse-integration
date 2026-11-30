import { describe, expect, it } from 'vitest';
import type { MenuResponse } from '@restaurant/shared';
import {
  estimateTotalCentavos,
  findMenuItem,
  menuItemName,
  type CartLine,
} from './menu';

/**
 * The menu is SERVER-OWNED: there is no client-side pricelist to hardcode.
 * These tests build a MenuResponse fixture (the same shape GET /menu returns)
 * and assert the display-only cart estimate never invents its own prices.
 */
const menu: MenuResponse = {
  items: [
    { menu_item_id: 'taco-pastor', item_name: 'Taco al pastor', unit_price_centavos: 3500 },
    { menu_item_id: 'taco-asada', item_name: 'Taco de asada', unit_price_centavos: 3500 },
    { menu_item_id: 'refresco', item_name: 'Refresco', unit_price_centavos: 2500 },
  ],
};

describe('findMenuItem / menuItemName', () => {
  it('looks items up by the server-owned id', () => {
    expect(findMenuItem(menu, 'taco-pastor')?.item_name).toBe('Taco al pastor');
    expect(menuItemName(menu, 'refresco')).toBe('Refresco');
  });

  it('falls back to the id for an unknown item (rendered as text)', () => {
    expect(menuItemName(menu, 'does-not-exist')).toBe('does-not-exist');
  });

  it('keeps every price as an integer-centavo value from the server payload', () => {
    expect(menu.items.every((i) => Number.isSafeInteger(i.unit_price_centavos))).toBe(true);
  });
});

describe('estimateTotalCentavos', () => {
  it('returns 0 for an empty cart', () => {
    expect(estimateTotalCentavos([], menu)).toBe(0);
  });

  it('multiplies quantity by the server unit price with integer math only', () => {
    const lines: CartLine[] = [{ menuItemId: 'taco-pastor', quantity: 2, lineNote: '' }];
    expect(estimateTotalCentavos(lines, menu)).toBe(7000);
  });

  it('sums mixed lines (2 x 3500 + 1 x 2500 = 9500)', () => {
    const lines: CartLine[] = [
      { menuItemId: 'taco-pastor', quantity: 2, lineNote: '' },
      { menuItemId: 'refresco', quantity: 1, lineNote: '' },
    ];
    expect(estimateTotalCentavos(lines, menu)).toBe(9500);
  });

  it('ignores unknown ids defensively instead of inventing a price', () => {
    const lines: CartLine[] = [{ menuItemId: 'does-not-exist', quantity: 1, lineNote: '' }];
    expect(estimateTotalCentavos(lines, menu)).toBe(0);
  });

  it('throws on a non-positive quantity (shared money guard)', () => {
    const lines: CartLine[] = [{ menuItemId: 'taco-pastor', quantity: 0, lineNote: '' }];
    expect(() => estimateTotalCentavos(lines, menu)).toThrow();
  });
});
