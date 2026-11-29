import type { Json, KitchenState, Tables, TablesInsert, TablesUpdate } from '@restaurant/shared';

export type OrderRow = Tables<'orders'>;
export type OrderItemRow = Tables<'order_items'>;
export type OutboxJobRow = Tables<'outbox_jobs'>;
export type WebhookEventRow = Tables<'loyverse_webhook_events'>;

export type NewOrder = TablesInsert<'orders'>;
/** Line items are passed without order_id; the adapter attaches the new order's id. */
export type NewOrderItem = Omit<TablesInsert<'order_items'>, 'order_id'>;
export type OrderPatch = TablesUpdate<'orders'>;
export type OutboxJobPatch = TablesUpdate<'outbox_jobs'>;

/**
 * Payload written to `loyverse_webhook_events.payload` (jsonb NOT NULL). Its
 * generated Insert/Row type is `NonNullable<Json>` because a top-level `null`
 * cannot be stored, while `Json` itself includes it. Keep this alias as the
 * single dev-owned source of that shape so the port, adapter, fake and call
 * site stay aligned and never reintroduce the TS2322 mismatch.
 */
export type WebhookEventPayload = NonNullable<Json>;

export interface OrderWithItems {
  order: OrderRow;
  items: OrderItemRow[];
}

export interface InsertedWebhookEvent {
  inserted: boolean;
  event: WebhookEventRow;
}

/** Slim shape of a public.loyverse_item_mappings row (menu_item_id -> variant UUID). */
export interface LoyverseItemMapping {
  menuItemId: string;
  loyverseVariantId: string;
}

/**
 * The database port (Postgres/Supabase boundary). Every method translates
 * library/unique/connection errors into typed DomainErrors at the call site;
 * the real adapter is never exercised against a live DB in this environment,
 * and all service tests replace this with an InMemoryDatabase fake.
 */
export interface Database {
  // menu -> real Loyverse variant UUID lookup (public.loyverse_item_mappings)
  getLoyverseItemMappings(): Promise<LoyverseItemMapping[]>;
  /**
   * Persist the live catalog mapping resolved at boot (upsert by menu_item_id,
   * which is UNIQUE). A failure is translated at the adapter boundary into a
   * typed DatabaseError; the boot sync treats it as non-fatal (the in-memory
   * live catalog is still usable). reference_variant_id is NOT NULL in the
   * schema, so the adapter mirrors the resolved variant id into that column.
   */
  upsertLoyverseItemMappings(mappings: readonly LoyverseItemMapping[]): Promise<void>;

  // orders
  insertOrder(order: NewOrder, items: NewOrderItem[]): Promise<OrderWithItems>;
  getOrderById(id: string): Promise<OrderRow | null>;
  getOrderWithItems(id: string): Promise<OrderWithItems | null>;
  getOrderByReceiptNumber(receiptNumber: string): Promise<OrderRow | null>;
  listOrdersByKitchenState(state?: KitchenState): Promise<OrderWithItems[]>;
  updateOrder(id: string, patch: OrderPatch): Promise<OrderRow>;

  // outbox jobs (create_receipt retry queue)
  enqueueCreateReceiptJob(orderId: string, now: Date): Promise<OutboxJobRow>;
  claimOutboxJobs(now: Date, limit: number): Promise<OutboxJobRow[]>;
  updateOutboxJob(id: string, patch: OutboxJobPatch): Promise<OutboxJobRow>;

  // webhook events (dedup by UNIQUE receipt_number, H8)
  insertWebhookEventIfAbsent(receiptNumber: string, payload: WebhookEventPayload): Promise<InsertedWebhookEvent>;
  markWebhookEventProcessed(id: string): Promise<void>;
}
