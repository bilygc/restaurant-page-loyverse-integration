import {
  MAX_NAME_LENGTH,
  decimalToCentavos,
  isIntegerCentavos,
} from '@restaurant/shared';
import { isUuid, sanitizeText } from '../common/util';
import type { MenuCatalogEntry } from '../menu/menu-pricelist';

/**
 * Pure, defensive mapping of the Loyverse catalog (GET /items) into a
 * server-owned live menu. External payloads are UNTRUSTED: every field is
 * parsed defensively, bounded, and sanitized. Decimal prices are converted to
 * INTEGER CENTAVOS through the single shared money helper, never with float
 * arithmetic. Only UUID-shaped variant ids survive (see buildLiveCatalog), so a
 * dummy 'variant-*' string can never reach POST /receipts.
 *
 * Shape reference: REST/Loyverse_API.postman_collection.json ("Get a list of
 * items"): { items: [{ id, item_name, deleted_at, variants: [{ variant_id,
 * sku, optionN_value, stores: [{ store_id, price, available_for_sale }],
 * default_price, deleted_at }] }], cursor }.
 */

/** Bounds for untrusted external payloads (defensive against hostile pages). */
const MAX_CATALOG_ITEMS = 1000;
const MAX_VARIANTS_PER_ITEM = 50;
const MAX_CURSOR_LENGTH = 512;
const MAX_ITEM_ID_LENGTH = 128;
const SLUG_MAX_LENGTH = MAX_NAME_LENGTH; // menu_item_id contract: 1..120

/** A store-filtered Loyverse variant, still carrying the external decimal price. */
export interface CatalogVariant {
  /** Raw variant id; buildLiveCatalog drops any non-UUID value. */
  variantId: string;
  sku: string | null;
  itemName: string;
  optionValues: string[];
  /** Decimal MXN price for our store (number or string), null when unusable. */
  price: string | number | null;
}

/** Result of mapping live variants into a server-owned menu catalog. */
export interface LiveMenuCatalog {
  entries: MenuCatalogEntry[];
  variantIds: Record<string, string>;
}

export interface ItemsPage {
  items: unknown[];
  /** Next-page cursor; null means this was the last page. */
  cursor: string | null;
}

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

const asString = (value: unknown): string | null =>
  typeof value === 'string' && value.trim().length > 0 ? value : null;

const isDecimalLike = (value: string): boolean => /^-?\d+(\.\d+)?$/.test(value.trim());

/** A soft-deleted record carries a non-null deleted_at. */
const isDeleted = (record: Record<string, unknown>): boolean =>
  record['deleted_at'] !== null && record['deleted_at'] !== undefined;

/** Accept an item object directly, or a { item: {...} } detail-response wrapper. */
function toItem(raw: unknown): Record<string, unknown> | null {
  const outer = asRecord(raw);
  if (!outer) return null;
  if (Array.isArray(outer['variants']) || 'item_name' in outer) return outer;
  return asRecord(outer['item']);
}

/** Bounded string token (cursor): reject value-shaped / oversized tokens. */
function asCursor(value: unknown): string | null {
  if (typeof value !== 'string' || value.length === 0 || value.length > MAX_CURSOR_LENGTH) {
    return null;
  }
  return value;
}

/**
 * Defensive parse of a GET /items page. Malformed / non-object payloads yield
 * an empty final page (never throws, so a bad response cannot hang boot).
 */
export function parseItemsPage(raw: unknown): ItemsPage {
  const record = asRecord(raw);
  if (!record) return { items: [], cursor: null };
  return {
    items: asArray(record['items']).slice(0, MAX_CATALOG_ITEMS),
    cursor: asCursor(record['cursor'] ?? record['next_cursor']),
  };
}

/** Does a list item already carry its variants inline? */
export function hasInlineVariants(raw: unknown): boolean {
  const item = toItem(raw);
  return item !== null && Array.isArray(item['variants']) && item['variants'].length > 0;
}

/** Extract a bounded item id for a defensive GET /items/{id} fallback. */
export function itemIdFrom(raw: unknown): string | null {
  const id = asString(toItem(raw)?.['id']);
  return id !== null && id.length <= MAX_ITEM_ID_LENGTH ? id : null;
}

/**
 * Pick the decimal price for OUR store from a variant. A store-specific FIXED
 * price wins; default_price is the fallback when no store row matches. An
 * explicitly unavailable variant yields null and is dropped later. The raw
 * value is preserved (string stays a string) so decimalToCentavos can parse it
 * without any float arithmetic.
 */
function priceForStore(variant: Record<string, unknown>, storeId: string): string | number | null {
  for (const entry of asArray(variant['stores'])) {
    const store = asRecord(entry);
    if (!store || asString(store['store_id']) !== storeId) continue;
    if (store['available_for_sale'] === false) return null;
    const price = store['price'];
    if (typeof price === 'number' && Number.isFinite(price) && price >= 0) return price;
    if (typeof price === 'string' && isDecimalLike(price)) return price.trim();
    return null;
  }
  const fallback = variant['default_price'];
  if (typeof fallback === 'number' && Number.isFinite(fallback) && fallback >= 0) return fallback;
  if (typeof fallback === 'string' && isDecimalLike(fallback)) return fallback.trim();
  return null;
}

/** Normalize raw Loyverse items into store-filtered catalog variants. */
export function collectCatalogVariants(items: unknown[], storeId: string): CatalogVariant[] {
  const result: CatalogVariant[] = [];
  for (const raw of items.slice(0, MAX_CATALOG_ITEMS)) {
    if (result.length >= MAX_CATALOG_ITEMS) break;
    const item = toItem(raw);
    if (!item || isDeleted(item)) continue;
    const itemName = sanitizeText(asString(item['item_name']) ?? '', MAX_NAME_LENGTH);
    const variants = asArray(item['variants']).slice(0, MAX_VARIANTS_PER_ITEM);
    for (const rawVariant of variants) {
      const variant = asRecord(rawVariant);
      if (!variant || isDeleted(variant)) continue;
      const optionValues = ['option1_value', 'option2_value', 'option3_value']
        .map((key) => asString(variant[key]))
        .filter((value): value is string => value !== null)
        .map((value) => sanitizeText(value, MAX_NAME_LENGTH));
      const sku = asString(variant['sku']);
      result.push({
        variantId: asString(variant['variant_id']) ?? '',
        sku: sku !== null ? sanitizeText(sku, MAX_NAME_LENGTH) : null,
        itemName,
        optionValues,
        price: priceForStore(variant, storeId),
      });
      if (result.length >= MAX_CATALOG_ITEMS) break;
    }
  }
  return result;
}

/** Lowercase, accent-folded, hyphenated slug bounded to the menu_item_id contract. */
function slugify(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, SLUG_MAX_LENGTH)
    .replace(/-+$/g, '');
}

/**
 * Build the server-owned LIVE catalog from normalized variants.
 *  - only UUID-shaped variant ids survive (no dummy 'variant-*' reaches a receipt)
 *  - prices are converted with the single shared decimalToCentavos helper
 *  - menu_item_id is a slug from sku (preferred) / item_name + option values
 *  - colliding slugs get a bounded numeric suffix
 */
export function buildLiveCatalog(variants: readonly CatalogVariant[]): LiveMenuCatalog {
  const entries: MenuCatalogEntry[] = [];
  const variantIds: Record<string, string> = {};
  const used = new Set<string>();

  for (const variant of variants) {
    if (!isUuid(variant.variantId)) continue;
    if (variant.price === null || variant.price === undefined) continue;
    let centavos: number;
    try {
      centavos = decimalToCentavos(variant.price);
    } catch {
      continue; // invalid external decimal -> drop the line, never throw
    }
    // A price-less / VARIABLE / free line must not become a $0 menu item.
    if (!isIntegerCentavos(centavos) || centavos <= 0) continue;

    const base =
      variant.sku && variant.sku.trim().length > 0
        ? variant.sku
        : [variant.itemName, ...variant.optionValues].filter((part) => part.trim().length > 0).join(' ');
    let slug = slugify(base);
    if (!slug) slug = slugify(variant.variantId);
    if (!slug) continue;

    let candidate = slug;
    let suffix = 2;
    while (used.has(candidate) && suffix < 10000) {
      candidate = `${slug}-${suffix++}`.slice(0, SLUG_MAX_LENGTH).replace(/-+$/g, '');
    }
    if (used.has(candidate)) continue;
    used.add(candidate);

    const displayParts = [variant.itemName, ...variant.optionValues].filter(
      (part) => part.trim().length > 0,
    );
    const displayName = sanitizeText(displayParts.join(' '), MAX_NAME_LENGTH) || candidate;

    entries.push({ menuItemId: candidate, itemName: displayName, unitPriceCentavos: centavos });
    variantIds[candidate] = variant.variantId;
  }

  return { entries, variantIds };
}
