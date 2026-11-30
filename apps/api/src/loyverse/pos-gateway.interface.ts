import type { CatalogVariant } from './catalog.mapper';

/** A single line on a receipt we create: only variant + quantity (Loyverse owns price). */
export interface ReceiptLineInput {
  variantId: string;
  quantity: number;
}

export interface CreateReceiptInput {
  storeId: string;
  /**
   * Our order id, written into the writable Loyverse `order` field, truncated
   * to the 20-char limit via toOrderRef (a full UUID would 400).
   */
  orderId: string;
  source: string;
  diningOption: string | null;
  note: string | null;
  lineItems: ReceiptLineInput[];
  paymentTypeId: string;
  totalCentavos: number;
}

export interface ReceiptRef {
  receiptNumber: string;
}

export interface NormalizedLineItem {
  variantId: string | null;
  itemName: string | null;
  quantity: number;
  unitPriceCentavos: number;
  lineNote: string | null;
}

/** Canonical receipt, fetched via GET (never built from an untrusted webhook body). */
export interface NormalizedReceipt {
  receiptNumber: string;
  source: string | null;
  order: string | null;
  createdAt: string | null;
  lineItems: NormalizedLineItem[];
  totalCentavos: number;
}

/**
 * Loyverse POS boundary. OUTBOUND receipt creation is OUTBOX-ONLY after the
 * split-screen decision (2026-11-22); POS ingestion (Flow B) is disabled, so
 * the ingest-only methods (getReceipt / listReceipts) are gone. A READ-ONLY
 * catalog fetch (fetchCatalog / GET /items) supports the boot-time live menu
 * sync — it never writes to Loyverse. Everything outward is behind this
 * injectable interface with a fake for tests (Open Risk Gate: real-device
 * validation remains a human step). NormalizedReceipt / NormalizedLineItem are
 * still used by normalizeReceipt, which findReceiptByOrder uses to parse the
 * receipt_number out of a GET /receipts?order=<id> response.
 */
export interface PosGateway {
  /** POST /receipts — register a web order as a sales receipt. */
  createReceipt(input: CreateReceiptInput): Promise<ReceiptRef>;
  /**
   * GET /receipts?order=<id> — reconciliation before a retry (idempotency).
   * Queries with the SAME truncated ref createReceipt writes (see toOrderRef,
   * Loyverse's 20-char `order` limit), then falls back to the full orderId for
   * legacy receipts written with the untruncated id (diag-1 / test-1).
   */
  findReceiptByOrder(orderId: string): Promise<ReceiptRef | null>;
  /**
   * GET /items (paginated, read-only) — live Loyverse catalog for the boot-time
   * menu sync. Returns store-filtered variants; a boundary failure is translated
   * into a typed PosGatewayError at the call site (the boot sync then falls back).
   */
  fetchCatalog(): Promise<CatalogVariant[]>;
}
