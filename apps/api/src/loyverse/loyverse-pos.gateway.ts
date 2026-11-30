import { Inject, Injectable } from '@nestjs/common';
import { PosGatewayError } from '../common/errors';
import type { PosErrorKind } from '../common/errors';
import type { Clock } from '../common/clock';
import type { AppConfig } from '../config/env';
import { APP_CONFIG, CLOCK, LOYVERSE_HTTP } from '../common/tokens';
import type { HttpClient } from './http-client';
import { buildReceiptCreatePayload, normalizeReceipt, toOrderRef } from './receipt.mapper';
import type { CreateReceiptInput, PosGateway, ReceiptRef } from './pos-gateway.interface';
import { SlidingWindowRateLimiter } from './rate-limiter';
import {
  collectCatalogVariants,
  hasInlineVariants,
  itemIdFrom,
  parseItemsPage,
} from './catalog.mapper';
import type { CatalogVariant } from './catalog.mapper';

interface LoyverseCreateResponse {
  receipt_number?: string;
  number?: string;
}

/** Loyverse caps list pages at 250; bound pages/detail GETs so boot can't hang. */
const CATALOG_PAGE_SIZE = 250;
const MAX_CATALOG_PAGES = 20;
const MAX_ITEM_DETAIL_FETCHES = 250;

const receiptsFrom = (value: unknown): unknown[] => {
  if (Array.isArray(value)) return value;
  if (value && typeof value === 'object') {
    const list = (value as Record<string, unknown>)['receipts'];
    if (Array.isArray(list)) return list;
  }
  return [];
};

/**
 * Real Loyverse adapter — OUTBOX-ONLY for writes after the split-screen
 * decision (2026-11-22). POS ingestion (the receipts.update webhook and receipt
 * poller) is disabled, so the ingest-only GET methods (getReceipt / listReceipts)
 * were removed. The two outbound receipt calls (createReceipt,
 * findReceiptByOrder) plus the READ-ONLY catalog fetch (fetchCatalog / GET /items)
 * go through the injected HttpClient and are rate-limited (300/300s). Every
 * library/network/HTTP error is translated into a typed PosGatewayError at the
 * call site — a raw error never escapes. See the boundary failure tests in
 * loyverse-pos.gateway.spec.ts.
 */
@Injectable()
export class LoyversePosGateway implements PosGateway {
  private readonly limiter: SlidingWindowRateLimiter;

  constructor(
    @Inject(LOYVERSE_HTTP) private readonly http: HttpClient,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(CLOCK) clock: Clock,
  ) {
    this.limiter = new SlidingWindowRateLimiter(
      clock,
      config.loyverseRateLimit,
      config.loyverseRateWindowMs,
    );
  }

  private acquire(): void {
    if (!this.limiter.tryAcquire()) {
      throw new PosGatewayError('Loyverse rate limit reached (300/300s)', 'rate_limit');
    }
  }

  async createReceipt(input: CreateReceiptInput): Promise<ReceiptRef> {
    this.acquire();
    const body = buildReceiptCreatePayload(input);
    try {
      const response = await this.http.post<LoyverseCreateResponse>('/receipts', body);
      const number = response?.receipt_number ?? response?.number;
      if (!number) {
        throw new PosGatewayError(
          'Loyverse create response missing receipt_number',
          'invalid_request',
        );
      }
      return { receiptNumber: number };
    } catch (err) {
      throw this.translate('createReceipt', err);
    }
  }

  /**
   * GET /receipts?order=<id> — reconciliation before a retry (idempotency).
   *
   * POST now writes the truncated ref (toOrderRef), so look that up FIRST. For
   * backward compat with receipts written before the 20-char fix (e.g. the
   * diag-1 / test-1 manual receipts whose `order` is the original id), fall
   * back to ONE lookup with the unmodified orderId — but only when truncation
   * actually changed the value, to avoid a duplicate GET. Each HTTP call goes
   * through the injected client + shared rate limiter; every boundary error is
   * translated into a typed PosGatewayError (a raw error never escapes).
   */
  async findReceiptByOrder(orderId: string): Promise<ReceiptRef | null> {
    const ref = toOrderRef(orderId);
    const found = await this.lookupReceiptOrder(ref);
    if (found) return found;
    if (ref !== orderId && orderId) {
      return this.lookupReceiptOrder(orderId);
    }
    return null;
  }

  private async lookupReceiptOrder(orderValue: string): Promise<ReceiptRef | null> {
    this.acquire();
    try {
      const response = await this.http.get<unknown>('/receipts', { order: orderValue });
      const list = receiptsFrom(response);
      for (const entry of list) {
        try {
          return { receiptNumber: normalizeReceipt(entry).receiptNumber };
        } catch {
          // skip malformed entries, look at the next candidate
        }
      }
      return null;
    } catch (err) {
      throw this.translate('findReceiptByOrder', err);
    }
  }

  /**
   * GET /items (read-only) for the boot-time live catalog sync. Variants come
   * inline in each list item (see the Postman collection); a bounded
   * GET /items/{id} fallback covers a response that omitted them. Every HTTP
   * call goes through the injected client + shared rate limiter, and ANY
   * library/network/HTTP error is translated into a typed PosGatewayError so a
   * raw error never escapes to the boot sync (which then falls back gracefully).
   */
  async fetchCatalog(): Promise<CatalogVariant[]> {
    const rawItems: unknown[] = [];
    let cursor: string | null = null;
    try {
      for (let page = 0; page < MAX_CATALOG_PAGES; page += 1) {
        this.acquire();
        const params: Record<string, string | number> = { limit: CATALOG_PAGE_SIZE };
        if (cursor) params.cursor = cursor;
        const pageRaw = await this.http.get<unknown>('/items', params);
        const parsed = parseItemsPage(pageRaw);
        rawItems.push(...parsed.items);
        cursor = parsed.cursor;
        if (!cursor) break;
      }

      const resolved: unknown[] = [];
      let detailFetches = 0;
      for (const raw of rawItems) {
        if (hasInlineVariants(raw)) {
          resolved.push(raw);
          continue;
        }
        const id = itemIdFrom(raw);
        if (!id || detailFetches >= MAX_ITEM_DETAIL_FETCHES) continue;
        detailFetches += 1;
        this.acquire();
        resolved.push(await this.http.get<unknown>(`/items/${encodeURIComponent(id)}`));
      }
      return collectCatalogVariants(resolved, this.config.loyverseStoreId);
    } catch (err) {
      throw this.translate('fetchCatalog', err);
    }
  }

  /** Translate any thrown error into a typed, retryable PosGatewayError. */
  private translate(operation: string, err: unknown): PosGatewayError {
    if (err instanceof PosGatewayError) return err;
    const candidate = err as {
      response?: { status?: number };
      status?: number;
      code?: string;
    } | null;
    const status = candidate?.response?.status ?? candidate?.status;
    const code = candidate?.code;
    let kind: PosErrorKind = 'unavailable';
    if (status === 401 || status === 403) kind = 'auth';
    else if (status === 429) kind = 'rate_limit';
    else if (status === 400 || status === 422) kind = 'invalid_request';
    else if (code === 'ECONNABORTED' || code === 'ETIMEDOUT') kind = 'unavailable';
    return new PosGatewayError(`Loyverse ${operation} failed`, kind, err);
  }
}
