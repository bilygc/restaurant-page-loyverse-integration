'use client';

import { useEffect, useRef } from 'react';
import Image from 'next/image';
import { MAX_NOTE_LENGTH, type MenuResponse, type OrderView } from '@restaurant/shared';
import { formatCentavos } from '@/lib/format';
import { stateLabel, syncBadgeClass, syncLabel } from '@/lib/kitchen';
import { findMenuItem, type CartLine } from '@/lib/menu';
import { M } from '@/lib/messages';
import { DISH_IMAGES, WHATSAPP_URL } from '@/lib/placeholders';
import {
  BagIcon,
  CheckIcon,
  ChevronRightIcon,
  CloseIcon,
  MinusIcon,
  PlusIcon,
  TrashIcon,
  WhatsAppIcon,
} from './icons';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  cart: readonly CartLine[];
  menu: MenuResponse | null;
  diningOption: string;
  onDiningOption: (value: string) => void;
  orderNote: string;
  onOrderNote: (value: string) => void;
  onChangeQty: (menuItemId: string, delta: number) => void;
  onRemoveItem: (menuItemId: string) => void;
  onLineNote: (menuItemId: string, value: string) => void;
  subtotalCentavos: number;
  isSubmitting: boolean;
  hasError: boolean;
  showSuccess: boolean;
  created: OrderView | null;
  showSimulate: boolean;
  menuReady: boolean;
  onSubmit: () => void;
  onReset: () => void;
}

function orderFolio(order: OrderView): string {
  return order.loyverse_receipt_number ?? order.id.slice(0, 8).toUpperCase();
}

/** Confirmation comes ONLY from the API response (never a redirect / URL param). */
function SuccessView({
  created,
  onReset,
}: {
  created: OrderView;
  onReset: () => void;
}) {
  return (
    <div className="scrollbar-sugoi flex-1 overflow-y-auto px-5 py-6">
      <div
        role="status"
        aria-live="polite"
        className="rounded-card border border-gold/50 bg-night-900/60 p-4"
      >
        <div className="flex items-center gap-2 text-gold">
          <CheckIcon className="h-6 w-6" />
          <h3 className="text-lg font-extrabold">{M.orderCreatedHeading}</h3>
        </div>
        <p className="mt-1 text-sm text-white/65">{M.orderCreatedNote}</p>
        <dl className="mt-4 grid grid-cols-1 gap-2 text-sm">
          <div className="flex justify-between gap-2 rounded-tile bg-white/5 px-3 py-2">
            <dt className="text-white/55">{M.folioLabel}</dt>
            <dd className="font-semibold text-white">#{orderFolio(created)}</dd>
          </div>
          <div className="flex justify-between gap-2 rounded-tile bg-white/5 px-3 py-2">
            <dt className="text-white/55">{M.totalConfirmed}</dt>
            <dd className="font-semibold tabular-nums text-gold-light">
              {formatCentavos(created.total_centavos)}
            </dd>
          </div>
          <div className="flex justify-between gap-2 rounded-tile bg-white/5 px-3 py-2">
            <dt className="text-white/55">{M.kitchenStateLabel}</dt>
            <dd className="font-semibold text-white">{stateLabel(created.kitchen_state)}</dd>
          </div>
          <div className="flex justify-between gap-2 rounded-tile bg-white/5 px-3 py-2">
            <dt className="text-white/55">{M.syncStatusLabel}</dt>
            <dd>
              <span
                className={`rounded-pill px-2 py-0.5 text-xs font-semibold ring-1 ${syncBadgeClass(created.sync_status)}`}
              >
                {syncLabel(created.sync_status)}
              </span>
            </dd>
          </div>
          {created.loyverse_receipt_number ? (
            <div className="flex justify-between gap-2 rounded-tile bg-white/5 px-3 py-2">
              <dt className="text-white/55">{M.receiptNumberLabel}</dt>
              <dd className="break-all font-mono text-xs text-white">
                {created.loyverse_receipt_number}
              </dd>
            </div>
          ) : null}
        </dl>
      </div>
      <button
        type="button"
        onClick={onReset}
        className="mt-5 min-h-[52px] w-full rounded-pill border border-gold bg-gold/10 text-sm font-bold text-gold transition hover:bg-gold hover:text-night-900"
      >
        {M.newOrderButton}
      </button>
    </div>
  );
}

/**
 * Right overlay drawer on desktop (~34%), bottom sheet on mobile. Backdrop is
 * dimmed + blurred. All a11y: role=dialog, aria-modal, Escape, backdrop click,
 * focus move on open / restore on close, and body scroll lock.
 */
export function CartDrawer(props: CartDrawerProps) {
  const {
    open,
    onClose,
    cart,
    menu,
    diningOption,
    onDiningOption,
    orderNote,
    onOrderNote,
    onChangeQty,
    onRemoveItem,
    onLineNote,
    subtotalCentavos,
    isSubmitting,
    hasError,
    showSuccess,
    created,
    showSimulate,
    menuReady,
    onSubmit,
    onReset,
  } = props;

  const closeRef = useRef<HTMLButtonElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    restoreFocusRef.current = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    const focusTimer = window.setTimeout(() => closeRef.current?.focus(), 0);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
      window.clearTimeout(focusTimer);
      restoreFocusRef.current?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  const showSuccessView = showSuccess && created !== null;
  const canSubmit = cart.length > 0 && !isSubmitting && menuReady;

  return (
    <>
      <div
        aria-hidden="true"
        onClick={onClose}
        className="animate-fade-in fixed inset-0 z-40 bg-black/65 backdrop-blur-sm"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cart-title"
        className="animate-slide-in-up fixed bottom-0 left-0 right-0 z-50 flex max-h-[88vh] flex-col overflow-hidden rounded-t-sheet border border-line bg-surface-drawer shadow-drawer md:animate-slide-in-right md:bottom-0 md:left-auto md:right-0 md:top-0 md:h-full md:max-h-none md:w-[34%] md:min-w-[380px] md:max-w-[460px] md:rounded-none md:rounded-l-sheet"
      >
        <div className="flex shrink-0 items-center gap-3 border-b border-line/70 px-5 py-4">
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-pill border border-line px-3 text-sm font-semibold text-white/80 transition hover:border-gold hover:text-gold"
          >
            <CloseIcon className="h-4 w-4" /> {M.cartClose}
          </button>
          <h2 id="cart-title" className="text-2xl font-extrabold text-white">
            {M.cartHeading}
          </h2>
        </div>

        {showSuccessView ? (
          <SuccessView created={created} onReset={onReset} />
        ) : cart.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-14 text-center">
            <BagIcon className="h-12 w-12 text-white/20" />
            <p className="text-lg font-bold text-white">{M.cartEmpty}</p>
            <p className="text-sm text-white/50">{M.cartEmptyBody}</p>
            {!menuReady ? (
              <p
                role="status"
                className="mt-2 rounded-tile border border-coral/40 bg-coral/10 px-3 py-2 text-sm text-coral"
              >
                {M.closedBody}
              </p>
            ) : null}
          </div>
        ) : (
          <>
            <div className="scrollbar-sugoi flex-1 overflow-y-auto px-5 py-4">
              <div role="group" aria-label={M.serviceTypeLabel} className="flex items-center gap-2">
                {M.diningOptions.map((option) => {
                  const selected = diningOption === option;
                  return (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => onDiningOption(selected ? '' : option)}
                      className={`min-h-[40px] rounded-pill px-4 py-2 text-sm font-bold transition ${
                        selected
                          ? 'bg-gold text-night-900'
                          : 'border border-gold/50 text-white/75 hover:text-gold'
                      }`}
                    >
                      {option}
                    </button>
                  );
                })}
              </div>

              <ul className="mt-5 flex flex-col gap-5">
                {cart.map((line, index) => {
                  const item = menu ? findMenuItem(menu, line.menuItemId) : undefined;
                  const name = item?.item_name ?? line.menuItemId; // untrusted API text
                  // Integer centavos × integer quantity (display only).
                  const lineTotal = (item?.unit_price_centavos ?? 0) * line.quantity;
                  return (
                    <li
                      key={line.menuItemId}
                      className="flex gap-3 border-b border-line/50 pb-5"
                    >
                      <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-tile">
                        <Image
                          src={DISH_IMAGES[index % DISH_IMAGES.length]}
                          alt=""
                          fill
                          sizes="64px"
                          className="object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-bold text-white sm:text-base">{name}</h3>
                          <span className="shrink-0 text-xs text-white/55">
                            {line.quantity}x
                          </span>
                        </div>

                        <div className="mt-2 flex items-center justify-between gap-2">
                          <div className="inline-flex items-center rounded-pill border border-line">
                            <button
                              type="button"
                              onClick={() => onChangeQty(line.menuItemId, -1)}
                              aria-label={`${M.decreaseAria} ${name}`}
                              className="flex h-9 w-9 items-center justify-center rounded-l-pill text-white/80 transition hover:bg-white/10"
                            >
                              <MinusIcon className="h-4 w-4" />
                            </button>
                            <span
                              aria-label={M.quantityLabel}
                              className="min-w-[2rem] text-center text-sm font-bold tabular-nums text-white"
                            >
                              {line.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => onChangeQty(line.menuItemId, 1)}
                              aria-label={`${M.increaseAria} ${name}`}
                              className="flex h-9 w-9 items-center justify-center rounded-r-pill text-white/80 transition hover:bg-white/10"
                            >
                              <PlusIcon className="h-4 w-4" />
                            </button>
                          </div>
                          <span className="text-sm font-bold tabular-nums text-white">
                            {formatCentavos(lineTotal)}
                          </span>
                        </div>

                        <div className="mt-2 flex items-center gap-2">
                          <label
                            htmlFor={`line-note-${line.menuItemId}`}
                            className="sr-only"
                          >
                            {M.lineNoteLabel} {name}
                          </label>
                          <input
                            id={`line-note-${line.menuItemId}`}
                            type="text"
                            maxLength={MAX_NOTE_LENGTH}
                            value={line.lineNote}
                            onChange={(event) =>
                              onLineNote(line.menuItemId, event.target.value)
                            }
                            placeholder={M.lineNotePlaceholder}
                            className="min-h-[38px] w-full rounded-tile border border-line bg-night-900/60 px-3 text-xs text-white placeholder:text-white/35"
                          />
                          <button
                            type="button"
                            onClick={() => onRemoveItem(line.menuItemId)}
                            aria-label={`${M.removeAria} ${name}`}
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-tile text-white/40 transition hover:bg-coral/10 hover:text-coral"
                          >
                            <TrashIcon className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>

              <div className="mt-5">
                <label htmlFor="order-note" className="sr-only">
                  {M.orderNoteLabel}
                </label>
                <textarea
                  id="order-note"
                  rows={2}
                  maxLength={MAX_NOTE_LENGTH}
                  value={orderNote}
                  onChange={(event) => onOrderNote(event.target.value)}
                  placeholder={M.orderNotePlaceholder}
                  className="w-full rounded-tile border border-line bg-night-900/60 px-3 py-3 text-sm text-white placeholder:text-white/35"
                />
              </div>
            </div>

            <div className="shrink-0 border-t border-line/70 bg-night-900/40 px-5 py-4">
              <dl className="flex flex-col gap-1.5 text-sm">
                <div className="flex justify-between text-white/70">
                  <dt>{M.subtotalLabel}:</dt>
                  <dd className="tabular-nums">{formatCentavos(subtotalCentavos)}</dd>
                </div>
                {/* TODO(dev): server-owned delivery_fee_centavos. Never invented here. */}
                <div className="flex justify-between text-white/70">
                  <dt>{M.shippingLabel}:</dt>
                  <dd className="text-gold/80">{M.shippingTbd}</dd>
                </div>
                <div className="mt-1 flex items-baseline justify-between border-t border-line/60 pt-2">
                  <dt className="text-lg font-extrabold text-white">{M.totalLabel}:</dt>
                  <dd>
                    <span className="text-2xl font-extrabold tabular-nums text-white">
                      {formatCentavos(subtotalCentavos)}
                    </span>
                    <span className="ml-1 text-xs text-white/45">
                      ({M.totalEstimateTag})
                    </span>
                  </dd>
                </div>
              </dl>
              <p className="mt-2 text-[11px] leading-snug text-white/40">
                {M.estimateDisclaimer}
              </p>
              <p className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-white/60">
                <WhatsAppIcon className="h-4 w-4 text-gold" /> {M.helpPrefix}{' '}
                <a
                  href={WHATSAPP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-gold underline underline-offset-2"
                >
                  {M.whatsappNumber}
                </a>
              </p>

              {hasError ? (
                <div
                  role="alert"
                  className="mt-3 rounded-tile border border-coral/50 bg-coral/10 p-3 text-sm text-coral"
                >
                  <p className="font-bold">{M.checkoutErrorTitle}</p>
                  <p className="text-white/70">{M.genericError}</p>
                  <button
                    type="button"
                    onClick={onSubmit}
                    className="mt-2 min-h-[40px] rounded-pill bg-coral px-4 text-sm font-bold text-night-900"
                  >
                    {M.retry}
                  </button>
                </div>
              ) : null}

              {showSimulate ? (
                <>
                  <button
                    type="button"
                    onClick={onSubmit}
                    disabled={!canSubmit}
                    aria-describedby="simulate-note"
                    className="mt-4 inline-flex min-h-[54px] w-full items-center justify-center gap-2 rounded-pill bg-gold px-5 text-base font-extrabold text-night-900 shadow-gold transition hover:bg-gold-light disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {isSubmitting ? M.processingButton : M.finalizeButton}
                    {!isSubmitting ? <ChevronRightIcon className="h-5 w-5" /> : null}
                  </button>
                  <p
                    id="simulate-note"
                    className="mt-2 text-center text-[11px] text-white/35"
                  >
                    {M.simulatePayNote}
                  </p>
                </>
              ) : (
                <p className="mt-4 rounded-tile bg-white/5 p-4 text-center text-sm text-white/60">
                  {M.paymentsSoon}
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </>
  );
}
