import { Logger } from '@nestjs/common';
import { isUuid, safeErrorTag } from '../common/util';
import type { AppConfig } from '../config/env';
import type { Database, LoyverseItemMapping } from '../database/database.port';

export interface MenuItemPrice {
  menuItemId: string;
  itemName: string;
  loyverseVariantId: string;
  /** Integer centavos. Server-owned — the client can never supply a price. */
  unitPriceCentavos: number;
}

export interface MenuPricelist {
  get(menuItemId: string): MenuItemPrice | undefined;
  /** All server-owned items for GET /menu. Insertion order is the display order. */
  all(): MenuItemPrice[];
}

/** One server-owned catalog line: name + integer-centavos price ONLY (no variant id). */
export interface MenuCatalogEntry {
  menuItemId: string;
  itemName: string;
  unitPriceCentavos: number;
}

/**
 * Authoritative, server-owned price catalog for the POC. There is no
 * menu_items table, so names/prices live here in INTEGER CENTAVOS. Loyverse
 * variant ids are deliberately NOT hardcoded here: they are resolved at boot by
 * resolveMenuVariantIds() from the DB table / env config. The GET /menu API
 * contract does not change and prices can never come from the client.
 */
export const SERVER_MENU_CATALOG: readonly MenuCatalogEntry[] = [
  { menuItemId: 'taco-pastor', itemName: 'Taco al pastor', unitPriceCentavos: 3500 },
  { menuItemId: 'taco-asada', itemName: 'Taco de asada', unitPriceCentavos: 4200 },
  { menuItemId: 'refresco', itemName: 'Refresco', unitPriceCentavos: 2500 },
];

/**
 * Last-resort, UUID-shaped placeholders. They mirror the synthetic ids in
 * supabase/seed.sql. These are NOT real / production variant ids: they exist so
 * an unconfigured LOCAL / offline run still sends a UUID — never a non-UUID
 * placeholder string that Loyverse rejects with 400 INVALID_VALUE_TYPE. A real
 * run MUST resolve ids from public.loyverse_item_mappings or
 * LOYVERSE_VARIANT_IDS (the resolver warns when it has to fall back to these).
 */
export const FALLBACK_VARIANT_IDS: Readonly<Record<string, string>> = Object.freeze({
  'taco-pastor': '00000000-0000-0000-0000-000000000001',
  'taco-asada': '00000000-0000-0000-0000-000000000002',
  refresco: '00000000-0000-0000-0000-000000000003',
});

/** Never emit a non-UUID variant id, even for a catalog line with no mapping. */
const UNSET_VARIANT_ID = '00000000-0000-0000-0000-000000000000';

const menuLogger = new Logger('MenuPricelist');

/**
 * Only a UUID-shaped variant id is ever handed to POST /receipts. Defense in
 * depth: resolveMenuVariantIds() and buildLiveCatalog() already filter, but a
 * poisoned / stale map must never leak a 'variant-*' string (the 400
 * INVALID_VALUE_TYPE regression). Falls back to a UUID-shaped placeholder.
 */
function pickVariantId(menuItemId: string, variantIds: Readonly<Record<string, string>>): string {
  const candidate = variantIds[menuItemId];
  if (isUuid(candidate)) return candidate;
  const fallback = FALLBACK_VARIANT_IDS[menuItemId];
  return isUuid(fallback) ? fallback : UNSET_VARIANT_ID;
}

/**
 * Resolve menu_item_id -> real Loyverse variant UUID at boot.
 *
 * Priority (highest wins): DB public.loyverse_item_mappings (preferred) > env
 * LOYVERSE_VARIANT_IDS (fallback) > UUID-shaped FALLBACK_VARIANT_IDS.
 *
 * Boundary contract: the DB read is a Postgres/Supabase boundary. ANY failure
 * (connection, RLS, schema drift) is caught, logged with a name-only tag and
 * swallowed, so a mapping lookup problem NEVER fails startup. Only UUID-shaped
 * ids are accepted, so a stale non-UUID placeholder can never reach
 * POST /receipts. Server-owned prices are untouched here.
 */
export async function resolveMenuVariantIds(
  db: Database,
  config: AppConfig,
): Promise<Record<string, string>> {
  const resolved: Record<string, string> = { ...FALLBACK_VARIANT_IDS };
  let configured = 0;

  // 1. Env fallback (optional JSON map of menu_item_id -> test-account UUID).
  for (const [menuItemId, variantId] of Object.entries(config.loyverseVariantIds)) {
    if (isUuid(variantId)) {
      resolved[menuItemId] = variantId;
      configured += 1;
    }
  }

  // 2. DB (preferred source) overrides env. A failure here is non-fatal.
  try {
    const mappings: LoyverseItemMapping[] = await db.getLoyverseItemMappings();
    for (const mapping of mappings) {
      if (isUuid(mapping.loyverseVariantId)) {
        resolved[mapping.menuItemId] = mapping.loyverseVariantId;
        configured += 1;
      }
    }
  } catch (err) {
    // safeErrorTag emits names/codes only — never host strings, secrets or ids.
    menuLogger.warn(`menu variant lookup failed, using env/placeholders: ${safeErrorTag(err)}`);
  }

  if (configured === 0) {
    menuLogger.warn(
      'no Loyverse variant mappings resolved (DB/env); using UUID-shaped placeholders — ' +
        'configure public.loyverse_item_mappings or LOYVERSE_VARIANT_IDS with real test-account ids',
    );
  }
  return resolved;
}

/**
 * Server-owned price catalog. Variant ids come from the boot-time resolver
 * (live Loyverse catalog, or DB/env fallback); when constructed directly in
 * unit tests it uses the UUID-shaped placeholders. get()/all() stay
 * synchronous, so MenuService / OrdersService / MenuController never have to
 * await a boundary call on the checkout path.
 *
 * `catalog` defaults to the static SERVER_MENU_CATALOG (used on the offline /
 * unreachable fallback). A successful live boot sync passes the live catalog
 * built from Loyverse data (real names + integer-centavos prices). Prices are
 * ALWAYS server-owned here — the client can never supply one.
 *
 * Built by the MenuModule factory (not a Nest-managed provider), so it is a
 * plain class: no @Injectable metadata is attached to its constructor.
 */
export class StaticMenuPricelist implements MenuPricelist {
  private readonly items: Map<string, MenuItemPrice>;

  constructor(
    variantIds: Readonly<Record<string, string>> = {},
    catalog: readonly MenuCatalogEntry[] = SERVER_MENU_CATALOG,
  ) {
    this.items = new Map<string, MenuItemPrice>(
      catalog.map((entry) => [
        entry.menuItemId,
        {
          ...entry,
          loyverseVariantId: pickVariantId(entry.menuItemId, variantIds),
        },
      ]),
    );
  }

  get(menuItemId: string): MenuItemPrice | undefined {
    return this.items.get(menuItemId);
  }

  all(): MenuItemPrice[] {
    return [...this.items.values()];
  }
}
