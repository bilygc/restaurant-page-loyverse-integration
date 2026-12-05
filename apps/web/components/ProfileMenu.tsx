'use client';

import { useEffect, useRef } from 'react';
import { M } from '@/lib/messages';
import {
  ChevronDownIcon,
  HistoryIcon,
  LogOutIcon,
  MapPinIcon,
  UserIcon,
} from './icons';

/**
 * Gold-outlined account dropdown. "Historial de Pedidos" is the gold-active
 * entry and links to #historial. TODO(auth): the other three are placeholders
 * until a session + profile/address endpoints exist (marked as "Próximamente").
 */
export function ProfileMenu({
  open,
  onToggle,
  onClose,
}: {
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  const itemClass =
    'flex w-full items-center gap-3 px-4 py-3 text-left text-sm font-semibold transition';

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={onToggle}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={M.profileAria}
        className="inline-flex min-h-[44px] items-center gap-2 rounded-pill border border-line bg-night-800 px-3 text-white/85 transition hover:border-gold hover:text-gold md:px-4"
      >
        <UserIcon className="h-5 w-5" />
        <span className="hidden text-sm font-semibold md:inline">{M.accountName}</span>
        <ChevronDownIcon className="hidden h-4 w-4 md:inline" />
      </button>

      {open ? (
        <div
          role="menu"
          aria-label={M.profileAria}
          className="animate-fade-in absolute right-0 top-[calc(100%+10px)] z-40 w-64 overflow-hidden rounded-card border-2 border-gold bg-night-900 shadow-card"
        >
          <ul className="flex flex-col py-1">
            <li role="none">
              <button
                type="button"
                role="menuitem"
                onClick={onClose}
                className={`${itemClass} text-white/85 hover:bg-white/5`}
              >
                <UserIcon className="h-4 w-4 text-gold" /> {M.profileMiPerfil}
                <span className="sr-only">{M.profileSoon}</span>
              </button>
            </li>
            <li role="none">
              <a
                role="menuitem"
                href="#historial"
                onClick={onClose}
                className={`${itemClass} bg-gold font-bold text-night-900 hover:bg-gold-light`}
              >
                <HistoryIcon className="h-4 w-4" /> {M.profileHistorial}
              </a>
            </li>
            <li role="none">
              <button
                type="button"
                role="menuitem"
                onClick={onClose}
                className={`${itemClass} text-white/85 hover:bg-white/5`}
              >
                <MapPinIcon className="h-4 w-4 text-gold" /> {M.profileDirecciones}
                <span className="sr-only">{M.profileSoon}</span>
              </button>
            </li>
            <li role="none">
              <button
                type="button"
                role="menuitem"
                onClick={onClose}
                className={`${itemClass} border-t border-line/60 text-white/85 hover:bg-white/5`}
              >
                <LogOutIcon className="h-4 w-4 text-gold" /> {M.profileCerrarSesion}
                <span className="sr-only">{M.profileSoon}</span>
              </button>
            </li>
          </ul>
        </div>
      ) : null}
    </div>
  );
}
