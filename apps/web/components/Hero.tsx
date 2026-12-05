import Image from 'next/image';
import { M } from '@/lib/messages';
import { HERO_IMAGE } from '@/lib/placeholders';

/**
 * Desktop: gold Pacifico script headline over a dark left scrim + sushi photo.
 * Mobile: rounded card with a bottom scrim and a bold italic white headline.
 */
export function Hero({ onOrderNow }: { onOrderNow: () => void }) {
  return (
    <section
      id="inicio"
      aria-label={M.heroAria}
      className="scroll-mt-24 mx-auto mt-4 max-w-[1400px] px-4 md:mt-6 md:px-8"
    >
      <div className="relative overflow-hidden rounded-sheet border border-line/50 bg-night-900 shadow-card md:rounded-[28px]">
        <div className="absolute inset-0">
          <Image
            src={HERO_IMAGE}
            alt={M.heroImageAlt}
            fill
            priority
            sizes="(max-width: 768px) 100vw, 1400px"
            className="object-cover object-center"
          />
        </div>
        <div aria-hidden="true" className="scrim-b absolute inset-0 md:hidden" />
        <div aria-hidden="true" className="scrim-l absolute inset-0 hidden md:block" />

        <div className="relative flex min-h-[340px] flex-col justify-end gap-4 px-6 pb-8 pt-28 sm:min-h-[380px] md:min-h-[420px] md:justify-center md:px-14 md:pb-10 md:pt-10">
          <h1 className="font-sans text-3xl font-extrabold italic leading-tight text-white drop-shadow-lg sm:text-4xl md:font-script md:text-6xl md:font-normal md:not-italic md:leading-[1.12] md:text-gold lg:text-7xl">
            {M.heroHeadline}
          </h1>
          <p className="hidden text-lg font-bold text-white md:block md:text-2xl">
            {M.heroSubhead}
          </p>
          <button
            type="button"
            onClick={onOrderNow}
            className="inline-flex min-h-[48px] w-fit items-center justify-center rounded-pill bg-coral px-7 py-3 text-sm font-bold text-night-900 shadow-gold transition hover:bg-coral-dark md:text-base"
          >
            {M.heroCta}
          </button>
        </div>
      </div>
    </section>
  );
}
