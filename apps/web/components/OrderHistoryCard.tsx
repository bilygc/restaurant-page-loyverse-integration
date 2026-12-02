'use client';

import { useState } from 'react';
import Image from 'next/image';
import { formatCentavos } from '@/lib/format';
import { M } from '@/lib/messages';
import { MOCK_ORDERS, type MockOrder } from '@/lib/placeholders';

/**
 * Static/demo order card. TODO(dev): GET /orders (auth-scoped, by the
 * unguessable public token) + GET /orders/:public_token. The two buttons only
 * surface an honest "soon" note for now (no invented endpoints).
 */
export function OrderHistoryCard({
  order,
  onReorder,
}: {
  order: MockOrder;
  onReorder: () => void;
}) {
  const [note, setNote] = useState<string | null>(null);
  const isDelivered = order.status === 'entregado';

  return (
    <article className="flex flex-col rounded-card border-2 border-gold/80 bg-night-800/85 p-4 shadow-card">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line/70 pb-3">
        <h3 className="text-lg font-extrabold italic text-white">#{order.folio}</h3>
        <span className="text-xs text-white/55">{order.date}</span>
        <span
          className={`ml-auto rounded-pill px-3 py-1 text-xs font-bold ${
            isDelivered ? 'bg-gold text-night-900' : 'bg-coral text-night-900'
          }`}
        >
          {isDelivered ? M.statusEntregado : M.statusEnCamino}
        </span>
      </header>

      <ul className="flex flex-1 flex-col gap-3 py-4">
        {order.items.map((line, index) => (
          <li key={index} className="flex items-center gap-3 border-b border-line/40 pb-2">
            <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-md">
              <Image src={line.image} alt="" fill sizes="40px" className="object-cover" />
            </div>
            <span className="text-sm text-white/85">
              {line.quantity}x {line.name}
            </span>
          </li>
        ))}
      </ul>

      <div className="flex items-center justify-between border-t border-line/70 pt-3">
        <span className="text-sm text-white/65">{M.orderTotalLabel}</span>
        <span className="text-base font-extrabold tabular-nums text-white">
          {formatCentavos(order.totalCentavos)}
        </span>
      </div>

      <div className="mt-4 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            onReorder();
            setNote(M.reorderSoon);
          }}
          className="min-h-[44px] rounded-pill bg-white px-4 py-2 text-sm font-bold text-night-900 transition hover:bg-gold"
        >
          {M.reorderButton}
        </button>
        <button
          type="button"
          onClick={() => setNote(M.detailSoon)}
          aria-expanded={note === M.detailSoon}
          className="min-h-[44px] text-sm font-semibold text-white/80 underline underline-offset-4 transition hover:text-gold"
        >
          {M.viewDetailButton}
        </button>
      </div>

      {note ? (
        <p
          role="status"
          className="mt-3 rounded-tile border border-gold/30 bg-gold/10 px-3 py-2 text-xs text-gold-light"
        >
          {note}
        </p>
      ) : null}
    </article>
  );
}

export function OrderHistorySection({ onReorder }: { onReorder: () => void }) {
  return (
    <section
      id="historial"
      className="bg-marble scroll-mt-24 mt-14 border-y border-line/60 py-12"
    >
      <div className="mx-auto max-w-[1400px] px-4 md:px-8">
        <h2 className="text-2xl font-extrabold text-white md:text-3xl">
          {M.historyHeading}
        </h2>
        <p className="mt-1 max-w-2xl text-xs leading-relaxed text-white/45">
          {M.historyMockNote}
        </p>
        {MOCK_ORDERS.length === 0 ? (
          <p className="mt-6 rounded-card border border-dashed border-line p-10 text-center text-sm text-white/55">
            {M.historyEmpty}
          </p>
        ) : (
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {MOCK_ORDERS.map((order) => (
              <OrderHistoryCard key={order.id} order={order} onReorder={onReorder} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
