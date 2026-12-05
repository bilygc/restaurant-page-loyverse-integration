import { Suspense } from 'react';
import { OrderFlow } from '@/components/OrderFlow';
import { fetchMenu } from '@/lib/server-api';
import type { MenuResult } from '@/lib/menu';
import { M } from '@/lib/messages';

// The menu is SERVER-OWNED and fetched per request from the NestJS API. Never
// prerender it as static content (prices/totals must always come from the API).
export const dynamic = 'force-dynamic';

/** Suspense fallback → dark, full-page "loading" state for the customer screen. */
function StorefrontSkeleton() {
  return (
    <div className="min-h-screen bg-texture">
      <div className="border-b border-line/60 bg-night-900/90">
        <div className="mx-auto flex max-w-[1400px] items-center gap-4 px-4 py-4 md:px-8">
          <div className="h-9 w-28 animate-pulse rounded bg-white/10" />
          <div className="h-8 w-44 animate-pulse rounded-pill bg-white/5" />
          <div className="ml-auto h-9 w-9 animate-pulse rounded-full bg-white/10" />
        </div>
      </div>
      <div className="mx-auto max-w-[1400px] px-4 pt-6 md:px-8">
        <div className="h-[340px] animate-pulse rounded-sheet bg-white/5 md:h-[420px]" />
        <div className="mt-6 hidden justify-center gap-8 md:flex">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-6 w-36 animate-pulse rounded bg-white/5" />
          ))}
        </div>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-64 animate-pulse rounded-card bg-white/5" />
          ))}
        </div>
      </div>
      <p role="status" className="sr-only">
        {M.menuLoading}
      </p>
    </div>
  );
}

/**
 * Async Server Component: fetch GET /menu server-to-server and reduce it to a
 * discriminated result. Loading is streamed via the Suspense fallback above;
 * an upstream/Zod failure becomes `error`, and an empty menu becomes `closed`.
 * Both are honest states that clearly block checkout inside <OrderFlow/>.
 */
async function MenuSection() {
  let result: MenuResult;
  try {
    const menu = await fetchMenu(); // validated with the shared menuResponseSchema
    result = menu.items.length > 0 ? { status: 'ready', menu } : { status: 'closed' };
  } catch {
    result = { status: 'error' };
  }
  return <OrderFlow menuResult={result} />;
}

export default function HomePage() {
  return (
    <Suspense fallback={<StorefrontSkeleton />}>
      <MenuSection />
    </Suspense>
  );
}
