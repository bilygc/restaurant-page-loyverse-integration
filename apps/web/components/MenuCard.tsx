import Image from 'next/image';
import type { MenuItemView } from '@restaurant/shared';
import { formatCentavos } from '@/lib/format';
import { M } from '@/lib/messages';
import { descriptionKeyForItem, imageForItem } from '@/lib/placeholders';
import { PlusIcon } from './icons';

/** Desktop: vertical card (photo / name / desc / price / gold pill). Mobile: thumb row. */
export function MenuCard({
  item,
  index,
  available,
  onAdd,
}: {
  item: MenuItemView;
  index: number;
  available: boolean;
  onAdd: (menuItemId: string) => void;
}) {
  const name = item.item_name; // untrusted API text — always rendered as text
  const description =
    M.menuDescriptions[descriptionKeyForItem(item, index)] ?? M.descriptionFallback;
  const image = imageForItem(item, index);

  return (
    <article className="group flex h-full flex-row gap-3 rounded-card border border-line/60 bg-surface-card p-3 shadow-card transition hover:border-gold/40 md:flex-col md:gap-0 md:overflow-hidden md:p-0">
      <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-tile md:h-44 md:w-full md:rounded-none">
        <Image
          src={image}
          alt={name}
          fill
          sizes="(max-width: 768px) 96px, 420px"
          className="object-cover transition-transform duration-300 group-hover:scale-105"
        />
        {!available ? (
          <div className="absolute inset-0 grid place-items-center bg-black/65">
            <span className="rounded-pill bg-night-900/90 px-3 py-1 text-xs font-bold text-coral">
              {M.soldOutLabel}
            </span>
          </div>
        ) : null}
      </div>

      <div className="flex min-w-0 flex-1 flex-col md:px-4 md:pb-4 md:pt-3">
        <h3 className="truncate text-base font-bold text-white md:text-lg">{name}</h3>
        <p className="mt-1 line-clamp-2 text-xs leading-snug text-white/55 md:text-sm">
          {description}
        </p>
        <div className="mt-auto flex items-center justify-between gap-2 pt-2 md:pt-4">
          <span className="text-base font-extrabold tabular-nums text-white md:text-lg">
            {formatCentavos(item.unit_price_centavos)}
          </span>
          <button
            type="button"
            disabled={!available}
            onClick={() => onAdd(item.menu_item_id)}
            aria-label={`${M.addButton} ${name}`}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-tile bg-gold text-night-900 shadow-gold transition hover:bg-gold-light disabled:cursor-not-allowed disabled:opacity-40 md:h-auto md:w-auto md:gap-1.5 md:rounded-pill md:px-4 md:py-2 md:text-sm md:font-bold"
          >
            <PlusIcon className="h-5 w-5 md:h-4 md:w-4" />
            <span className="hidden md:inline">{M.addButton}</span>
          </button>
        </div>
      </div>
    </article>
  );
}
