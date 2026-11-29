import { describe, expect, it } from 'vitest';
import { shouldShowSimulatePay } from './payment';

/**
 * Regression guard for the storefront submit / "Simular pago" button.
 *
 * The button is a POC-only control: it MUST stay hidden in a production build
 * and whenever the public flag is unset (fail-closed). It "disappeared" because
 * NEXT_PUBLIC_PAYMENT_MODE was missing from every apps/web/.env* file; these
 * cases lock in the guard that the env fix relies on and make a production
 * leak impossible to introduce silently.
 */
describe('shouldShowSimulatePay', () => {
  it('shows the button in development when the public mode is mock', () => {
    expect(shouldShowSimulatePay('mock', 'development')).toBe(true);
  });

  it('shows the button in test when the public mode is mock', () => {
    expect(shouldShowSimulatePay('mock', 'test')).toBe(true);
  });

  it('NEVER shows the button in a production build, even with mode=mock', () => {
    expect(shouldShowSimulatePay('mock', 'production')).toBe(false);
  });

  it('is fail-closed when the public mode is unset (the original bug)', () => {
    expect(shouldShowSimulatePay(undefined, 'development')).toBe(false);
  });

  it('is fail-closed for any non-mock mode (live, empty, wrong case)', () => {
    expect(shouldShowSimulatePay('live', 'development')).toBe(false);
    expect(shouldShowSimulatePay('', 'development')).toBe(false);
    expect(shouldShowSimulatePay('MOCK', 'development')).toBe(false);
  });

  it('is fail-closed when NODE_ENV is unknown', () => {
    expect(shouldShowSimulatePay('mock', undefined)).toBe(false);
  });
});
