import Link from 'next/link';
import { M } from '@/lib/messages';
import { WHATSAPP_URL } from '@/lib/placeholders';
import { FacebookIcon, InstagramIcon, WhatsAppIcon } from './icons';

/** Floating WhatsApp pill + anchor placeholders for the inferred views. */
export function WhatsAppFooter() {
  return (
    <footer
      id="contacto"
      className="scroll-mt-24 mt-14 border-t border-line/60 bg-night-950/90"
    >
      <div className="mx-auto max-w-[1400px] px-4 py-10 md:px-8">
        <div className="grid gap-7 sm:grid-cols-3">
          <section id="promociones" className="scroll-mt-24">
            <h2 className="font-script text-2xl text-gold">{M.promoHeading}</h2>
            <p className="mt-2 text-sm leading-relaxed text-white/55">{M.promoBody}</p>
          </section>
          <section id="nosotros" className="scroll-mt-24">
            <h2 className="font-script text-2xl text-gold">{M.aboutHeading}</h2>
            <p className="mt-2 text-sm leading-relaxed text-white/55">{M.aboutBody}</p>
          </section>
          <section className="scroll-mt-24">
            <h2 className="font-script text-2xl text-gold">{M.contactHeading}</h2>
            <p className="mt-2 text-sm leading-relaxed text-white/55">{M.hoursPill}</p>
            <p className="mt-1 text-sm font-semibold text-gold">{M.whatsappNumber}</p>
          </section>
        </div>

        <div className="mt-9 flex justify-center">
          <a
            href={WHATSAPP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex flex-wrap items-center justify-center gap-3 rounded-pill border border-line bg-night-800 px-5 py-3 shadow-card transition hover:border-gold"
          >
            <WhatsAppIcon className="h-5 w-5 text-gold" />
            <span className="font-script text-lg text-white">{M.footerOrderPrefix}</span>
            <span className="font-bold text-gold">{M.whatsappNumber}</span>
            <span aria-hidden="true" className="mx-1 hidden h-5 w-px bg-line sm:block" />
            <span title={M.socialFacebook} className="text-white/70">
              <FacebookIcon className="h-4 w-4" />
            </span>
            <span title={M.socialInstagram} className="text-white/70">
              <InstagramIcon className="h-4 w-4" />
            </span>
          </a>
        </div>

        <nav
          aria-label={M.nav.menu}
          className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm"
        >
          <a href="#menu" className="text-white/65 transition hover:text-gold">
            {M.nav.menu}
          </a>
          <a href="#promociones" className="text-white/65 transition hover:text-gold">
            {M.nav.promociones}
          </a>
          <a href="#nosotros" className="text-white/65 transition hover:text-gold">
            {M.nav.nosotros}
          </a>
          <a href="#contacto" className="text-white/65 transition hover:text-gold">
            {M.nav.contacto}
          </a>
          <Link href="/cocina" className="text-white/35 transition hover:text-gold">
            {M.kitchenLink}
          </Link>
        </nav>

        <p className="mt-4 text-center text-xs text-white/30">
          {M.brandTitle} · {M.brandSubtitle}
        </p>
      </div>
    </footer>
  );
}
