import { describe, expect, it } from 'vitest';
import {
  advanceLabel,
  BOARD_COLUMNS,
  columnAccentClass,
  columnTitle,
  nextState,
  stateLabel,
  syncBadgeClass,
  syncLabel,
  webOrderBadgeClass,
} from './kitchen';
import { M } from './messages';

describe('BOARD_COLUMNS', () => {
  it('is exactly the three non-terminal columns, in display order', () => {
    expect([...BOARD_COLUMNS]).toEqual(['nuevo', 'en_preparacion', 'listo']);
  });
});

describe('nextState', () => {
  it('delegates to the shared state machine, one forward step at a time', () => {
    expect(nextState('nuevo')).toBe('en_preparacion');
    expect(nextState('en_preparacion')).toBe('listo');
    expect(nextState('listo')).toBe('entregado');
  });

  it('is null for the terminal (entregado) state', () => {
    expect(nextState('entregado')).toBeNull();
  });
});

describe('Spanish labels (es-MX)', () => {
  it('stateLabel / columnTitle / syncLabel', () => {
    expect(stateLabel('nuevo')).toBe('Nuevo');
    expect(stateLabel('en_preparacion')).toBe('En preparación');
    expect(stateLabel('listo')).toBe('Listo');
    expect(stateLabel('entregado')).toBe('Entregado');
    expect(columnTitle('en_preparacion')).toBe('En preparación');
    expect(syncLabel('pending')).toBe('Pendiente');
    expect(syncLabel('synced')).toBe('Sincronizado');
    expect(syncLabel('failed')).toBe('Con reintento');
  });
});

describe('web-only board (POS orders stay in Loyverse KDS)', () => {
  it('renders a single static "Web" badge with no amber/POS origin branch', () => {
    expect(webOrderBadgeClass).toContain('blue');
    expect(webOrderBadgeClass).not.toContain('amber');
    expect(M.webOrderBadge).toBe('Web');
  });

  it('no longer exposes the origin label map or the "Origen" caption', () => {
    expect(M).not.toHaveProperty('originLabels');
    expect(M).not.toHaveProperty('originCaption');
  });

  it('states the web-only scope explicitly in the header copy', () => {
    expect(M.kitchenScopeNote).toContain('Solo pedidos web');
    expect(M.kitchenScopeNote).toContain('Loyverse');
  });
});

describe('advanceLabel', () => {
  it('labels each forward step', () => {
    expect(advanceLabel('nuevo')).toBe('Iniciar preparación');
    expect(advanceLabel('en_preparacion')).toBe('Marcar listo');
    expect(advanceLabel('listo')).toBe('Marcar entregado');
  });

  it('is null when there is no forward step (terminal state)', () => {
    expect(advanceLabel('entregado')).toBeNull();
  });
});

describe('presentation class maps', () => {
  it('syncBadgeClass covers all three sync statuses', () => {
    expect(syncBadgeClass('synced')).toContain('emerald');
    expect(syncBadgeClass('pending')).toContain('slate');
    expect(syncBadgeClass('failed')).toContain('red');
  });

  it('columnAccentClass covers all four kitchen states', () => {
    expect(columnAccentClass('nuevo')).toContain('blue');
    expect(columnAccentClass('en_preparacion')).toContain('amber');
    expect(columnAccentClass('listo')).toContain('emerald');
    expect(columnAccentClass('entregado')).toContain('slate');
  });
});
