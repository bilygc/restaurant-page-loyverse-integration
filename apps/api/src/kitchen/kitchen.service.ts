import { Inject, Injectable } from '@nestjs/common';
import { canTransition, isKitchenBoardState } from '@restaurant/shared';
import type { KitchenOrderView, KitchenState } from '@restaurant/shared';
import { ConflictError, NotFoundError } from '../common/errors';
import { toOrderView } from '../common/order-view';
import { DATABASE } from '../common/tokens';
import type { Database } from '../database/database.port';

/**
 * Kitchen board (flow C). SPLIT-SCREEN decision (2026-11-22): `/cocina` is
 * WEB-ONLY — POS/dine-in orders stay in the Loyverse KDS on its own screen and
 * are never ingested into our board. Every board read path (list, ?state=, SSE)
 * goes through this method, so the single `origin === 'web'` filter here makes
 * all of them web-only. `origin` is kept in the view for now. State transitions
 * are validated against the single shared state machine. Totals in every view
 * are recomputed server-side from line items (toOrderView).
 *
 * The board shows ONLY the three active columns (nuevo / en_preparacion / listo)
 * ordered oldest-first by created_at; `entregado` has left the board. An
 * explicit ?state= query still allows looking at any single state (e.g. for the
 * human H-tests). Both the filter and the ordering are applied here so they hold
 * regardless of the database adapter. Filtering here (not in the DB port) also
 * keeps the outbox worker's unfiltered read intact.
 */
@Injectable()
export class KitchenService {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async list(state?: KitchenState): Promise<KitchenOrderView[]> {
    const rows = await this.db.listOrdersByKitchenState(state);
    // SPLIT-SCREEN: POS orders are NOT part of our board. Filter by origin
    // before any state filter so ?state= is web-only too, and the SSE feed
    // (which calls list() with no args) stays web-only as a consequence.
    const web = rows.filter(({ order }) => order.origin === 'web');
    const visible = state
      ? web
      : web.filter(({ order }) => isKitchenBoardState(order.kitchen_state));
    return [...visible]
      .sort((a, b) => a.order.created_at.localeCompare(b.order.created_at))
      .map(({ order, items }) => toOrderView(order, items));
  }

  async advance(id: string, next: KitchenState): Promise<KitchenOrderView> {
    const existing = await this.db.getOrderWithItems(id);
    if (!existing) throw new NotFoundError('Order not found');
    if (!canTransition(existing.order.kitchen_state, next)) {
      throw new ConflictError(
        `Invalid kitchen transition: ${existing.order.kitchen_state} -> ${next}`,
      );
    }
    const updated = await this.db.updateOrder(id, { kitchen_state: next });
    return toOrderView(updated, existing.items);
  }
}
