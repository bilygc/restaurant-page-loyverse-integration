import { describe, expect, it } from "vitest";
import type { MenuItemView } from "@restaurant/shared";
import {
  CATEGORY_IDS,
  DISH_IMAGES,
  MOCK_ORDERS,
  categoryForItem,
  descriptionKeyForItem,
  imageForItem,
  isAvailable,
} from "./placeholders";

/**
 * The placeholder mapping is PURE (no API, no DOM, no prices). These tests lock
 * in that it never invents a price, always returns a bundled/known value, and
 * that the static order-history money stays in integer centavos.
 */
const item = (name: string): MenuItemView => ({
  menu_item_id: name || "unknown",
  item_name: name,
  unit_price_centavos: 18500,
});

const CATEGORY_SET = new Set<string>(CATEGORY_IDS);
const DESCRIPTION_SET = new Set<string>([
  "empanizado",
  "natural",
  "especial",
  "teriyaki",
  "entrada",
  "bebida",
]);

describe("imageForItem", () => {
  it("always returns a bundled placeholder path, deterministic by index", () => {
    for (let i = 0; i < 12; i++) {
      const path = imageForItem(item("x"), i);
      expect(DISH_IMAGES).toContain(path);
      expect(path.startsWith("/images/")).toBe(true);
    }
    expect(imageForItem(item("a"), 0)).toBe(imageForItem(item("z"), 0));
  });

  it("cycles through every bundled image", () => {
    const seen = new Set(DISH_IMAGES.map((_, i) => imageForItem(item("x"), i)));
    expect(seen.size).toBe(DISH_IMAGES.length);
  });
});

describe("categoryForItem", () => {
  it("returns a known CategoryId for arbitrary/unknown names", () => {
    for (const name of ["Rollos raros", "Coca Cola", "Edamame", "Mar y Tierra", ""]) {
      expect(CATEGORY_SET.has(categoryForItem(item(name), 0))).toBe(true);
    }
  });

  it("uses keyword hints when available", () => {
    expect(categoryForItem(item("Refresco de limonada"), 0)).toBe("bebidas");
    expect(categoryForItem(item("Sopa de miso"), 0)).toBe("entradas");
  });

  it("keeps the first defaulted item in 'rollos' so the default tab is populated", () => {
    expect(categoryForItem(item("mystery"), 0)).toBe("rollos");
  });
});

describe("descriptionKeyForItem", () => {
  it("never invents an unknown key", () => {
    for (let i = 0; i < 20; i++) {
      expect(DESCRIPTION_SET.has(descriptionKeyForItem(item(`mystery ${i}`), i))).toBe(true);
    }
  });

  it("matches keywords", () => {
    expect(descriptionKeyForItem(item("Coca Cola"), 0)).toBe("bebida");
    expect(descriptionKeyForItem(item("Pollo Teriyaki"), 0)).toBe("teriyaki");
  });
});

describe("isAvailable", () => {
  it("is a boolean placeholder (true until the API exposes stock)", () => {
    expect(typeof isAvailable(item("x"), 0)).toBe("boolean");
    expect(isAvailable(item("x"), 0)).toBe(true);
  });
});

describe("MOCK_ORDERS (static demo data)", () => {
  it("uses integer centavos only and positive quantities", () => {
    expect(MOCK_ORDERS.length).toBeGreaterThan(0);
    for (const order of MOCK_ORDERS) {
      expect(Number.isSafeInteger(order.totalCentavos)).toBe(true);
      expect(order.totalCentavos).toBeGreaterThan(0);
      expect(order.items.length).toBeGreaterThan(0);
      for (const line of order.items) expect(line.quantity).toBeGreaterThan(0);
    }
  });

  it("has a valid status and a non-empty folio", () => {
    for (const order of MOCK_ORDERS) {
      expect(["entregado", "en_camino"]).toContain(order.status);
      expect(order.folio.length).toBeGreaterThan(0);
    }
  });
});
