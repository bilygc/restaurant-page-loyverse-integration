import { formatCentavos } from '@/lib/format';
import { M } from '@/lib/messages';
import { BagIcon } from './icons';

/** Sticky gold bar (mobile only). Opens the cart bottom sheet. */
export function MobileStickyBar({
  count,
  subtotalCentavos,
  onClick,
}: {
  count: number;
  subtotalCentavos: number;
  onClick: () => void;
}) {
  const label =
    count > 0
      ? `${count} ${count === 1 ? M.articleSingular : M.articlePlural} • ${formatCentavos(subtotalCentavos)}`
      : M.mobileBarEmpty;

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 md:hidden">
      <button
        type="button"
        onClick={onClick}
        className="flex w-full items-center justify-between gap-3 rounded-t-sheet bg-gold px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4 text-night-900 shadow-[0_-8px_24px_rgba(0,0,0,0.55)]"
      >
        <span className="text-sm font-extrabold tabular-nums sm:text-base">{label}</span>
        <span className="flex shrink-0 items-center gap-2 text-sm font-extrabold sm:text-base">
          {M.viewCart}
          <BagIcon className="h-5 w-5" />
        </span>
      </button>
    </div>
  );
}
