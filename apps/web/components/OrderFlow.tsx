'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  MAX_ITEMS_PER_ORDER,
  MAX_NOTE_LENGTH,
  MAX_QUANTITY,
  type CreateOrderInput,
  type OrderView,
} from '@restaurant/shared';
import { ApiError, createOrder } from '@/lib/client-api';
import { estimateTotalCentavos, type CartLine, type MenuResult } from '@/lib/menu';
import { shouldShowSimulatePay } from '@/lib/payment';
import { M } from '@/lib/messages';
import { categoryForItem, isAvailable, type CategoryId } from '@/lib/placeholders';
import { SiteHeader } from './SiteHeader';
import { Hero } from './Hero';
import { CategoryNav } from './CategoryNav';
import { MenuCard } from './MenuCard';
import { CartDrawer } from './CartDrawer';
import { OrderHistorySection } from './OrderHistoryCard';
import { MobileStickyBar } from './MobileStickyBar';
import { WhatsAppFooter } from './WhatsAppFooter';

/**
 * plan.md §9.5 + task guard: "Simular pago" (surfaced here as "Finalizar
 * Pedido") is a POC-only control shown ONLY when the PUBLIC payment mode is
 * mock AND this is not a production build. Both values are inlined at build
 * time by Next.js. Fail-closed: an unset mode hides the button. The mock charge
 * happens inside POST /orders; a 201 is the API's confirmation it is paid.
 */
const SHOW_SIMULATE = shouldShowSimulatePay(
  process.env.NEXT_PUBLIC_PAYMENT_MODE,
  process.env.NODE_ENV,
);

type Phase = 'idle' | 'submitting' | 'success' | 'error';

/** Idempotency token; works even over plain http (no secure context needed). */
function makeIdempotencyKey(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/**
 * Honest blocking states: the server menu could not load (error) or is empty
 * (restaurant not accepting orders / closed). Both clearly block checkout —
 * no menu, no cart, no pay button. Loading is the page's Suspense fallback.
 */
function MenuProblem({
  status,
  onRetry,
}: {
  status: 'error' | 'closed';
  onRetry: () => void;
}) {
  const isError = status === 'error';
  return (
    <section
      role={isError ? 'alert' : 'status'}
      className="mx-auto mt-10 max-w-xl rounded-card border border-gold/40 bg-night-800 p-8 text-center shadow-card"
    >
      <h2 className="text-xl font-bold text-gold">
        {isError ? M.menuErrorHeading : M.closedHeading}
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-white/65">
        {isError ? M.menuErrorBody : M.closedBody}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-5 inline-flex min-h-[44px] items-center rounded-pill bg-gold px-5 text-sm font-bold text-night-900 transition hover:bg-gold-light"
      >
        {M.retry}
      </button>
    </section>
  );
}

export function OrderFlow({ menuResult }: { menuResult: MenuResult }) {
  const router = useRouter();
  const [cart, setCart] = useState<CartLine[]>([]);
  const [diningOption, setDiningOption] = useState('');
  const [orderNote, setOrderNote] = useState('');
  const [phase, setPhase] = useState<Phase>('idle');
  const [created, setCreated] = useState<OrderView | null>(null);

  // ---- Storefront UI state ----
  const [cartOpen, setCartOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [activeCategory, setActiveCategory] = useState<CategoryId>('rollos');
  const [search, setSearch] = useState('');

  // Synchronous guard against double submits, plus a key that stays stable for
  // one cart (so retries of the same order reuse it). Cleared on "new order".
  const submittingRef = useRef(false);
  const idempotencyKeyRef = useRef('');

  // ---- State machine (PRESERVED) ----
  function addItem(menuItemId: string) {
    setCart((prev) => {
      const existing = prev.find((line) => line.menuItemId === menuItemId);
      if (existing) {
        return prev.map((line) =>
          line.menuItemId === menuItemId
            ? { ...line, quantity: Math.min(MAX_QUANTITY, line.quantity + 1) }
            : line,
        );
      }
      if (prev.length >= MAX_ITEMS_PER_ORDER) return prev;
      return [...prev, { menuItemId, quantity: 1, lineNote: '' }];
    });
  }

  function changeQty(menuItemId: string, delta: number) {
    setCart((prev) =>
      prev
        .map((line) =>
          line.menuItemId === menuItemId
            ? { ...line, quantity: Math.min(MAX_QUANTITY, Math.max(0, line.quantity + delta)) }
            : line,
        )
        .filter((line) => line.quantity > 0),
    );
  }

  function removeItem(menuItemId: string) {
    setCart((prev) => prev.filter((line) => line.menuItemId !== menuItemId));
  }

  function setLineNote(menuItemId: string, value: string) {
    setCart((prev) =>
      prev.map((line) =>
        line.menuItemId === menuItemId ? { ...line, lineNote: value } : line,
      ),
    );
  }

  function buildInput(): CreateOrderInput {
    return {
      // NO prices here. The server recomputes integer centavos from its own
      // pricelist. Only ids, quantities and (bounded, untrusted) notes.
      items: cart.map((line) => ({
        menu_item_id: line.menuItemId,
        quantity: line.quantity,
        ...(line.lineNote.trim() ? { line_note: line.lineNote.trim() } : {}),
      })),
      ...(diningOption ? { dining_option: diningOption } : {}),
      ...(orderNote.trim() ? { note: orderNote.trim() } : {}),
    };
  }

  async function handleSubmit() {
    if (!SHOW_SIMULATE || cart.length === 0 || submittingRef.current) return;
    submittingRef.current = true;
    if (!idempotencyKeyRef.current) idempotencyKeyRef.current = makeIdempotencyKey();
    const key = idempotencyKeyRef.current;
    setPhase('submitting');
    try {
      const result = await createOrder(buildInput(), key);
      setCreated(result); // status comes ONLY from the API response (201 = paid in mock)
      setPhase('success');
    } catch (err) {
      // Do not surface raw upstream detail to customers; keep it honest/generic.
      void (err instanceof ApiError ? err.detail : '');
      setPhase('error');
    } finally {
      submittingRef.current = false;
    }
  }

  function handleReset() {
    setCart([]);
    setDiningOption('');
    setOrderNote('');
    setCreated(null);
    setPhase('idle');
    idempotencyKeyRef.current = '';
    setCartOpen(false);
  }

  // ---- Derived (server-owned prices only) ----
  const menu = menuResult.status === 'ready' ? menuResult.menu : null;
  const menuReady = menu !== null;
  const subtotal = cart.length > 0 && menu ? estimateTotalCentavos(cart, menu) : 0;
  const cartCount = cart.reduce((total, line) => total + line.quantity, 0);

  const { visibleItems, usedFallback } = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('es-MX');
    const all = (menu?.items ?? []).map((item, index) => ({ item, index }));
    const matched = all.filter(({ item, index }) => {
      if (query && !item.item_name.toLocaleLowerCase('es-MX').includes(query)) return false;
      if (activeCategory === 'populares') return true;
      return categoryForItem(item, index) === activeCategory;
    });
    // TODO(dev/dba): MenuItemView has no `category` yet. An arbitrary real menu
    // can leave a placeholder tab empty; fall back to the whole menu (with an
    // honest note) so the storefront never looks broken. Delete once added.
    if (matched.length === 0 && !query && all.length > 0) {
      return { visibleItems: all, usedFallback: true };
    }
    return { visibleItems: matched, usedFallback: false };
  }, [menu, search, activeCategory]);

  // ---- Stable callbacks (CartDrawer's focus/scroll-lock effect depends on onClose) ----
  const openCart = useCallback(() => {
    setProfileOpen(false);
    setCartOpen(true);
  }, []);
  const closeCart = useCallback(() => setCartOpen(false), []);
  const toggleProfile = useCallback(() => setProfileOpen((prev) => !prev), []);
  const closeProfile = useCallback(() => setProfileOpen(false), []);

  const scrollToMenu = useCallback(() => {
    document.getElementById('menu')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const handleCategoryLink = useCallback(
    (id: CategoryId) => {
      setActiveCategory(id);
      scrollToMenu();
    },
    [scrollToMenu],
  );

  const handleReorder = useCallback(() => {
    // TODO(dev): needs GET /orders/:public_token + real item ids to re-add.
    scrollToMenu();
  }, [scrollToMenu]);

  const emptyMessage = search.trim() ? M.searchEmpty : M.categoryEmpty;

  return (
    <div className="min-h-screen bg-texture pb-24 text-white md:pb-0">
      <SiteHeader
        cartCount={cartCount}
        onCartClick={openCart}
        search={search}
        onSearchChange={setSearch}
        profileOpen={profileOpen}
        onToggleProfile={toggleProfile}
        onCloseProfile={closeProfile}
        onCategoryLink={handleCategoryLink}
      />

      <main>
        <Hero onOrderNow={scrollToMenu} />

        <section
          id="menu"
          aria-labelledby="menu-heading"
          className="scroll-mt-24 mx-auto mt-4 max-w-[1400px] px-4 md:mt-6 md:px-8"
        >
          <h2 id="menu-heading" className="sr-only">
            {M.menuHeading}
          </h2>

          {menu ? (
            <>
              <CategoryNav active={activeCategory} onChange={setActiveCategory} />
              {usedFallback ? (
                <p className="mt-4 text-center text-xs text-white/40">
                  {M.categoryFallbackNote}
                </p>
              ) : null}
              {visibleItems.length === 0 ? (
                <p className="mt-6 rounded-card border border-dashed border-line bg-night-800/60 p-10 text-center text-sm text-white/55">
                  {emptyMessage}
                </p>
              ) : (
                <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {visibleItems.map(({ item, index }) => (
                    <li key={item.menu_item_id}>
                      <MenuCard
                        item={item}
                        index={index}
                        available={isAvailable(item, index)}
                        onAdd={addItem}
                      />
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-5 text-center text-[11px] text-white/35">
                {M.estimateDisclaimer}
              </p>
            </>
          ) : (
            <MenuProblem
              status={menuResult.status === 'error' ? 'error' : 'closed'}
              onRetry={() => router.refresh()}
            />
          )}
        </section>

        <OrderHistorySection onReorder={handleReorder} />
      </main>

      <WhatsAppFooter />

      <MobileStickyBar
        count={cartCount}
        subtotalCentavos={subtotal}
        onClick={openCart}
      />

      <CartDrawer
        open={cartOpen}
        onClose={closeCart}
        cart={cart}
        menu={menu}
        diningOption={diningOption}
        onDiningOption={setDiningOption}
        orderNote={orderNote}
        onOrderNote={setOrderNote}
        onChangeQty={changeQty}
        onRemoveItem={removeItem}
        onLineNote={setLineNote}
        subtotalCentavos={subtotal}
        isSubmitting={phase === 'submitting'}
        hasError={phase === 'error'}
        showSuccess={phase === 'success' && created !== null}
        created={created}
        showSimulate={SHOW_SIMULATE}
        menuReady={menuReady}
        onSubmit={handleSubmit}
        onReset={handleReset}
      />
    </div>
  );
}
