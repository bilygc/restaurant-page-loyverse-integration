import { M } from '@/lib/messages';
import { CATEGORY_IDS, type CategoryId } from '@/lib/placeholders';

/** Script tabs on desktop, scrollable emoji chips on mobile (same state). */
export function CategoryNav({
  active,
  onChange,
}: {
  active: CategoryId;
  onChange: (id: CategoryId) => void;
}) {
  return (
    <nav aria-label={M.categoryNavAria} className="mt-6">
      <div className="mx-auto hidden max-w-[920px] items-end justify-center gap-6 border-b border-line/70 px-4 md:flex lg:gap-10">
        {CATEGORY_IDS.filter((id) => id !== 'populares').map((id) => {
          const isActive = active === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChange(id)}
              aria-pressed={isActive}
              className={`relative -mb-px whitespace-nowrap pb-3 pt-2 font-script text-xl transition-colors lg:text-2xl ${
                isActive ? 'text-gold' : 'text-white/75 hover:text-white'
              }`}
            >
              {M.categoryLabels[id].desktop}
              {isActive ? (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 -bottom-px h-[3px] rounded-full bg-gold"
                />
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-1 md:hidden">
        {CATEGORY_IDS.map((id) => {
          const isActive = active === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChange(id)}
              aria-pressed={isActive}
              className={`flex shrink-0 items-center gap-2 rounded-pill border px-4 py-2 text-sm font-semibold transition ${
                isActive
                  ? 'border-gold bg-gold text-night-900'
                  : 'border-line bg-surface text-white/85'
              }`}
            >
              <span aria-hidden="true">{M.categoryLabels[id].emoji}</span>
              {M.categoryLabels[id].mobile}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
