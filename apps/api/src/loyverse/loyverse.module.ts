import { Module } from '@nestjs/common';
import { APP_CONFIG, LOYVERSE_HTTP, POS_GATEWAY } from '../common/tokens';
import type { AppConfig } from '../config/env';
import { AxiosLoyverseHttpClient } from './http-client';
import { LoyversePosGateway } from './loyverse-pos.gateway';

/** Bounded timeout for each Loyverse HTTP call (network boundary). */
const LOYVERSE_HTTP_TIMEOUT_MS = 8000;

/**
 * SPLIT-SCREEN decision (2026-11-22): `/cocina` is WEB-ONLY and POS/dine-in
 * orders stay in the Loyverse KDS. POS ingestion (Flow B: the receipts.update
 * webhook controller, the receipt poller and IngestionService) is DISABLED and
 * removed — there is no endpoint and no scheduled poll, so no POS receipt can
 * ever become one of our orders.
 *
 * This module is OUTBOX-ONLY for writes. It provides and exports POS_GATEWAY
 * (createReceipt / findReceiptByOrder / fetchCatalog) and LOYVERSE_HTTP so
 * OutboxModule can push web orders into Loyverse as sales receipts (flow D /
 * H6) and MenuModule can fetch the READ-ONLY catalog at boot (live menu sync).
 * The HTTP client, rate limiter, receipt mapper and gateway are all kept
 * intact. No POS ingestion / webhook controller lives here.
 */
@Module({
  providers: [
    {
      provide: LOYVERSE_HTTP,
      useFactory: (config: AppConfig) =>
        new AxiosLoyverseHttpClient(
          config.loyverseApiBaseUrl,
          config.loyverseAccessToken,
          LOYVERSE_HTTP_TIMEOUT_MS,
        ),
      inject: [APP_CONFIG],
    },
    { provide: POS_GATEWAY, useClass: LoyversePosGateway },
  ],
  exports: [POS_GATEWAY, LOYVERSE_HTTP],
})
export class LoyverseModule {}
