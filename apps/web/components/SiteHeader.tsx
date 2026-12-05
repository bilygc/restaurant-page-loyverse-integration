'use client';

import { useState } from 'react';
import { M } from '@/lib/messages';
import type { CategoryId } from '@/lib/placeholders';
import { CartIcon, ClockIcon, SearchIcon } from './icons';
import { ProfileMenu } from './ProfileMenu';

interface SiteHeaderProps {
  cartCount: number;
  onCartClick: () => void;
  search: string;
  onSearchChange: (value: string) => void;
  profileOpen: boolean;
  onToggleProfile: () => void;
  onCloseProfile: () => void;
  onCategoryLink: (id: CategoryId) => void;
}

export function SiteHeader({
  cartCount,
  onCartClick,
  search,
  onSearchChange,
  profileOpen,
  onToggleProfile,
  onCloseProfile,
  onCategoryLink,
}: SiteHeaderProps) {
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  const cartLabel = `${M.cartAria} (${cartCount} ${cartCount === 1 ? M.articleSingular : M.articlePlural})`;

  return (
    <header className="sticky top-0 z-30 border-b border-line/60 bg-night-900/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1400px] items-center gap-2 px-4 py-3 md:gap-5 md:px-8 md:py-4">
        {/* Cursive Sugoi logo */}
        <a
          href="#inicio"
          className="flex shrink-0 flex-col items-center leading-none"
          aria-label={M.brandTitle}
        >
          <span className="font-script text-3xl text-white md:text-4xl">{M.brandName}</span>
          <span className="mt-0.5 text-[9px] font-bold tracking-[0.45em] text-gold md:text-[10px]">
            {M.brandTagline}
          </span>
        </a>

        {/* Hours pill (both breakpoints) */}
        <span
          aria-label={M.hoursLabel}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-pill border border-line bg-night-800 px-2.5 py-1.5 text-[9px] font-semibold text-white/80 sm:px-3 sm:text-xs md:ml-2"
        >
          <ClockIcon className="h-3.5 w-3.5 text-gold" />
          {M.hoursPill}
        </span>

        {/* Desktop category nav */}
        <nav aria-label={M.menuHeading} className="ml-4 hidden items-center gap-6 lg:flex">
          <a href="#contacto" className="text-sm font-semibold text-white/70 transition hover:text-gold">
            {M.nav.horario}
          </a>
          <a
            href="#menu"
            onClick={() => onCategoryLink('rollos')}
            className="text-sm font-semibold text-gold underline decoration-2 underline-offset-8"
          >
            {M.nav.rollos}
          </a>
          <a
            href="#menu"
            onClick={() => onCategoryLink('entradas')}
            className="text-sm font-semibold text-white/70 transition hover:text-gold"
          >
            {M.nav.entradas}
          </a>
          <a
            href="#menu"
            onClick={() => onCategoryLink('bebidas')}
            className="text-sm font-semibold text-white/70 transition hover:text-gold"
          >
            {M.nav.bebidas}
          </a>
        </nav>

        {/* Desktop search */}
        <div className="ml-auto hidden items-center gap-2 rounded-pill border border-line bg-night-800 px-4 py-2 md:flex lg:w-56">
          <SearchIcon className="h-4 w-4 shrink-0 text-white/40" />
          <label htmlFor="menu-search" className="sr-only">
            {M.searchAria}
          </label>
          <input
            id="menu-search"
            type="search"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder={M.searchPlaceholder}
            className="w-full bg-transparent text-sm text-white placeholder:text-white/40 focus:outline-none"
          />
        </div>

        {/* Right controls */}
        <div className="ml-auto flex items-center gap-2 md:ml-0">
          <button
            type="button"
            onClick={() => setMobileSearchOpen((prev) => !prev)}
            aria-label={M.searchAria}
            aria-expanded={mobileSearchOpen}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-line bg-night-800 text-white/85 transition hover:border-gold hover:text-gold md:hidden"
          >
            <SearchIcon className="h-5 w-5" />
          </button>

          <ProfileMenu
            open={profileOpen}
            onToggle={onToggleProfile}
            onClose={onCloseProfile}
          />

          {/* Desktop cart (mobile uses the sticky bottom bar) */}
          <button
            type="button"
            onClick={onCartClick}
            aria-label={cartLabel}
            className="relative hidden h-11 w-11 items-center justify-center rounded-full border border-line bg-night-800 text-white/85 transition hover:border-gold hover:text-gold md:flex"
          >
            <CartIcon className="h-5 w-5" />
            <span className="absolute -right-1 -top-1 grid h-5 min-w-[1.25rem] place-items-center rounded-full bg-coral px-1 text-[10px] font-extrabold text-night-900">
              {cartCount}
            </span>
          </button>
        </div>
      </div>

      {/* Mobile expandable search */}
      {mobileSearchOpen ? (
        <div className="border-t border-line/60 px-4 py-3 md:hidden">
          <label htmlFor="menu-search-mobile" className="sr-only">
            {M.searchAria}
          </label>
          <div className="flex items-center gap-2 rounded-pill border border-line bg-night-800 px-4 py-2">
            <SearchIcon className="h-4 w-4 shrink-0 text-white/40" />
            <input
              id="menu-search-mobile"
              type="search"
              value={search}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder={M.searchPlaceholder}
              className="w-full bg-transparent text-sm text-white placeholder:text-white/40 focus:outline-none"
            />
          </div>
        </div>
      ) : null}
    </header>
  );
}
