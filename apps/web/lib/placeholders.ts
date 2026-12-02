/**
 * LOCAL PLACEHOLDER MAPPING — POC storefront only. This is NOT an API contract.
 *
 * The shared MenuItemView currently exposes ONLY
 *   { menu_item_id, item_name, unit_price_centavos }.
 * The mockups call for a photo, a category and a description per item. Rather
 * than change the schema (out of scope for the web app), every visual-only field
 * is derived here from LOCAL, bundled assets + deterministic keyword hints.
 * Prices are NEVER defined here: they always come from the server menu.
 *
 * TODO(dev/dba): add `image_url`, `category` and `description` to MenuItemView
 *   (packages/shared/src/domain/menu.dto.ts) and delete this mapping. If the
 *   images end up in Supabase Storage, allow-list that host in next.config.js
 *   (report the host; do not guess it) before using next/image with it.
 * TODO(dev): GET /orders (auth-scoped history by the unguessable public token)
 *   does not exist. MOCK_ORDERS below is static demo data. "Volver a pedir" and
 *   "Ver detalle" need real order items + GET /orders/:public_token.
 * TODO(dev): the "Envío" (delivery_fee_centavos) must be server-owned. It is
 *   displayed as "A confirmar" and is NEVER computed or sent by the client.
 * TODO(dev): auth/session (account name, profile, saved addresses, logout) and
 *   an `available`/`stock` flag for honest sold-out states.
 */
import type { MenuItemView } from "@restaurant/shared";

export type CategoryId =
  | "populares"
  | "rollos"
  | "naturales"
  | "entradas"
  | "bebidas";

/** "populares" is a synthetic "show everything" tab, not a real API category. */
export const CATEGORY_IDS: readonly CategoryId[] = [
  "populares",
  "rollos",
  "naturales",
  "entradas",
  "bebidas",
];

export type DescriptionKey =
  | "empanizado"
  | "natural"
  | "especial"
  | "teriyaki"
  | "entrada"
  | "bebida";

/** Bundled photos cropped from the local mockups (no external image host). */
export const HERO_IMAGE = "/images/hero.jpg";
export const DISH_IMAGES: readonly string[] = [
  "/images/dish-1.jpg",
  "/images/dish-2.jpg",
  "/images/dish-3.jpg",
  "/images/dish-4.jpg",
  "/images/dish-5.jpg",
  "/images/dish-6.jpg",
];

/** Placeholder deep-link. The number itself is UI copy in lib/messages.ts. */
export const WHATSAPP_URL = "https://wa.me/526673066821";

const KEYWORDS: ReadonlyArray<{
  key: DescriptionKey;
  category: CategoryId;
  words: readonly string[];
}> = [
  {
    key: "bebida",
    category: "bebidas",
    words: ["bebida", "refresco", "agua", "coca", "limonada", "té", "cerveza", "jugo", "soda", "sprite", "fanta"],
  },
  {
    key: "entrada",
    category: "entradas",
    words: ["entrada", "edamame", "sopa", "ensalada", "gyoza", "tempura", "taco", "boneless"],
  },
  {
    key: "teriyaki",
    category: "entradas",
    words: ["teriyaki", "pollo", "arroz", "yakimeshi", "platillo"],
  },
  {
    key: "natural",
    category: "naturales",
    words: ["natural", "california", "salmon", "salmón", "maki", "nigiri", "vegetariano"],
  },
  {
    key: "especial",
    category: "rollos",
    words: ["especial", "flameado", "mar y tierra", "tampico", "campeche", "sugoi special", "dragon"],
  },
  {
    key: "empanizado",
    category: "rollos",
    words: ["empanizado", "sugoi", "queso", "hot", "crunch"],
  },
];

const DESCRIPTION_KEYS: readonly DescriptionKey[] = [
  "empanizado",
  "natural",
  "especial",
  "teriyaki",
  "entrada",
  "bebida",
];

const DEFAULT_CATEGORIES: readonly CategoryId[] = [
  "rollos",
  "naturales",
  "entradas",
  "bebidas",
];

function lowered(item: MenuItemView): string {
  return item.item_name.toLocaleLowerCase("es-MX");
}

/** Deterministic placeholder description selector (copy lives in messages.ts). */
export function descriptionKeyForItem(
  item: MenuItemView,
  index: number,
): DescriptionKey {
  const name = lowered(item);
  for (const entry of KEYWORDS) {
    if (entry.words.some((word) => name.includes(word))) return entry.key;
  }
  return DESCRIPTION_KEYS[index % DESCRIPTION_KEYS.length];
}

/** Deterministic placeholder category. TODO: replace with the API `category`. */
export function categoryForItem(
  item: MenuItemView,
  index: number,
): CategoryId {
  const name = lowered(item);
  for (const entry of KEYWORDS) {
    if (entry.words.some((word) => name.includes(word))) return entry.category;
  }
  // Round-robin keeps index 0 in "rollos" so the default tab is never empty.
  return DEFAULT_CATEGORIES[index % DEFAULT_CATEGORIES.length];
}

/** Bundled placeholder photo. TODO: replace with the API `image_url`. */
export function imageForItem(_item: MenuItemView, index: number): string {
  return DISH_IMAGES[index % DISH_IMAGES.length];
}

/**
 * Availability placeholder. TODO(dev/dba): needs `available`/`stock` on
 * MenuItemView. The storefront already renders the "Agotado" badge + a disabled
 * add button when this returns false (see MenuCard).
 */
export function isAvailable(_item: MenuItemView, _index: number): boolean {
  return true;
}

/* ---- Order history: static demo data (never sent anywhere) ---- */
export interface MockOrderItem {
  quantity: number;
  name: string; // untrusted text, always rendered as text by React
  image: string;
}

export interface MockOrder {
  id: string;
  folio: string;
  date: string;
  status: "entregado" | "en_camino";
  items: readonly MockOrderItem[];
  /** Integer centavos. Display-only; the server owns real totals. */
  totalCentavos: number;
}

const IMG_SUGOI = "/images/dish-1.jpg";
const IMG_MAR_TIERRA = "/images/dish-3.jpg";

export const MOCK_ORDERS: readonly MockOrder[] = [
  {
    id: "mock-1",
    folio: "08429",
    date: "15 Nov 2026",
    status: "entregado",
    items: [
      { quantity: 1, name: "Sugoi Special Roll", image: IMG_SUGOI },
      { quantity: 1, name: "Mar y Tierra", image: IMG_MAR_TIERRA },
    ],
    totalCentavos: 28000,
  },
  {
    id: "mock-2",
    folio: "08429",
    date: "15 Nov 2026",
    status: "en_camino",
    items: [
      { quantity: 1, name: "Mar y Tierra", image: IMG_MAR_TIERRA },
      { quantity: 1, name: "Sugoi Special Roll", image: IMG_SUGOI },
    ],
    totalCentavos: 27000,
  },
  {
    id: "mock-3",
    folio: "08428",
    date: "15 Nov 2026",
    status: "en_camino",
    items: [
      { quantity: 1, name: "Sugoi Special Roll", image: IMG_SUGOI },
      { quantity: 1, name: "Mar y Tierra", image: IMG_MAR_TIERRA },
    ],
    totalCentavos: 28000,
  },
  {
    id: "mock-4",
    folio: "08429",
    date: "15 Nov 2026",
    status: "entregado",
    items: [
      { quantity: 1, name: "Sugoi Special Roll", image: IMG_SUGOI },
      { quantity: 1, name: "Mar y Tierra", image: IMG_MAR_TIERRA },
    ],
    totalCentavos: 28000,
  },
  {
    id: "mock-5",
    folio: "08420",
    date: "15 Nov 2026",
    status: "en_camino",
    items: [
      { quantity: 1, name: "Sugoi Special Roll", image: IMG_SUGOI },
      { quantity: 1, name: "Mar y Tierra", image: IMG_MAR_TIERRA },
    ],
    totalCentavos: 28000,
  },
  {
    id: "mock-6",
    folio: "08420",
    date: "15 Nov 2026",
    status: "en_camino",
    items: [
      { quantity: 1, name: "Sugoi Special Roll", image: IMG_SUGOI },
      { quantity: 1, name: "Mar y Tierra", image: IMG_MAR_TIERRA },
    ],
    totalCentavos: 28000,
  },
];
