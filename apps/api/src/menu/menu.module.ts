import { Module } from '@nestjs/common';
import { APP_CONFIG, DATABASE, MENU_PRICELIST, POS_GATEWAY } from '../common/tokens';
import type { AppConfig } from '../config/env';
import type { Database } from '../database/database.port';
import type { PosGateway } from '../loyverse/pos-gateway.interface';
import { LoyverseModule } from '../loyverse/loyverse.module';
import { MenuController } from './menu.controller';
import type { MenuPricelist } from './menu-pricelist';
import { resolveBootPricelist } from './loyverse-catalog-sync';
import { MenuService } from './menu.service';

/**
 * The pricelist is built ONCE at boot. When LOYVERSE_SYNC_ON_BOOT is enabled the
 * factory fetches the LIVE Loyverse catalog (real items / variant UUIDs /
 * integer-centavos prices) and upserts the mapping into
 * public.loyverse_item_mappings. If Loyverse is unreachable it falls back to
 * DB -> env -> UUID-shaped placeholders, so startup never fails and the
 * checkout path never awaits a boundary call (MenuPricelist stays synchronous).
 * Server-owned prices (integer centavos) live in the catalog either way; the
 * client can never supply a price.
 */
@Module({
  imports: [LoyverseModule],
  controllers: [MenuController],
  providers: [
    MenuService,
    {
      provide: MENU_PRICELIST,
      useFactory: async (
        db: Database,
        config: AppConfig,
        pos: PosGateway,
      ): Promise<MenuPricelist> => resolveBootPricelist(pos, db, config),
      inject: [DATABASE, APP_CONFIG, POS_GATEWAY],
    },
  ],
  exports: [MENU_PRICELIST],
})
export class MenuModule {}
