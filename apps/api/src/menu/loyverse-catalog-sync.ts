import { Logger } from '@nestjs/common';
import { safeErrorTag } from '../common/util';
import type { AppConfig } from '../config/env';
import type { Database } from '../database/database.port';
import { buildLiveCatalog } from '../loyverse/catalog.mapper';
import type { PosGateway } from '../loyverse/pos-gateway.interface';
import type { MenuPricelist } from './menu-pricelist';
import { resolveMenuVariantIds, StaticMenuPricelist } from './menu-pricelist';

const logger = new Logger('LoyverseCatalogSync');

/**
 * Offline / unreachable fallback: the static server-owned catalog with variant
 * ids resolved from DB -> env -> UUID-shaped placeholders. resolveMenuVariantIds
 * already swallows its own DB boundary failure, so this never throws.
 */
async function fallbackPricelist(db: Database, config: AppConfig): Promise<MenuPricelist> {
  return new StaticMenuPricelist(await resolveMenuVariantIds(db, config));
}

/**
 * Build MENU_PRICELIST ONCE at boot from the LIVE Loyverse catalog:
 *  1. fetch the real items/variants (read-only GET /items),
 *  2. persist menu_item_id -> real variant UUID (best-effort DB upsert),
 *  3. build the server-owned catalog from live names + integer-centavos prices.
 *
 * Boundary contract: BOTH the Loyverse fetch and the DB upsert are handled at
 * the call site. ANY failure (network, 401/429, malformed payload, DB down) is
 * caught, logged with a names-only tag (safeErrorTag — never hosts, ids, values
 * or secrets) and falls back to DB -> env -> placeholders. This function NEVER
 * throws, so startup is never blocked and the checkout path never awaits a
 * network call (the pricelist stays synchronous).
 */
export async function resolveBootPricelist(
  pos: PosGateway,
  db: Database,
  config: AppConfig,
): Promise<MenuPricelist> {
  if (!config.loyverseSyncOnBoot) {
    return fallbackPricelist(db, config);
  }

  try {
    const variants = await pos.fetchCatalog();
    const live = buildLiveCatalog(variants);
    if (live.entries.length === 0) {
      logger.warn(
        'Loyverse catalog returned no usable variants; using DB/env/placeholder fallbacks',
      );
      return fallbackPricelist(db, config);
    }

    // Cache the resolved mapping for the next boot. A DB failure must NOT discard
    // an already-good live catalog, so it is handled separately and only warned.
    try {
      await db.upsertLoyverseItemMappings(
        Object.entries(live.variantIds).map(([menuItemId, loyverseVariantId]) => ({
          menuItemId,
          loyverseVariantId,
        })),
      );
    } catch (err) {
      logger.warn(`Loyverse catalog mapping upsert failed: ${safeErrorTag(err)}`);
    }

    logger.log('Loyverse catalog synced from live items (boot)');
    return new StaticMenuPricelist(live.variantIds, live.entries);
  } catch (err) {
    logger.warn(
      `Loyverse catalog sync unavailable, using DB/env/placeholder fallbacks: ${safeErrorTag(err)}`,
    );
    return fallbackPricelist(db, config);
  }
}
