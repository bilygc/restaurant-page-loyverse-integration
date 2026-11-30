import { describe, expect, it } from 'vitest';
import { ConfigError, PaymentModeError } from '../common/errors';
import { parseAppConfig } from './env';
import type { RawEnv } from './env';

const validEnv = (overrides: RawEnv = {}): RawEnv => ({
  NODE_ENV: 'development',
  PAYMENT_MODE: 'mock',
  SUPABASE_URL: 'http://127.0.0.1:54321',
  SUPABASE_SERVICE_ROLE_KEY: 'service-role-key',
  LOYVERSE_ACCESS_TOKEN: 'loyverse-token',
  LOYVERSE_STORE_ID: 'store-1',
  LOYVERSE_PAYMENT_TYPE_ID: 'payment-type-1',
  LOYVERSE_WEBHOOK_TOKEN: 'unguessable-url-token',
  KITCHEN_PIN: '1234',
  ...overrides,
});

describe('parseAppConfig (boot-time validation)', () => {
  it('parses a valid environment and applies defaults', () => {
    const cfg = parseAppConfig(validEnv());
    expect(cfg.paymentMode).toBe('mock');
    expect(cfg.port).toBe(3000);
    expect(cfg.loyverseRateLimit).toBe(300);
    expect(cfg.loyverseRateWindowMs).toBe(300000);
    expect(cfg.schedulersEnabled).toBe(true);
    expect(Object.isFrozen(cfg)).toBe(true);
  });

  it('disables schedulers in the test environment', () => {
    expect(parseAppConfig(validEnv({ NODE_ENV: 'test' })).schedulersEnabled).toBe(false);
  });

  describe('boot guard (plan.md §9.5)', () => {
    it('REFUSES to boot with mock payment in production', () => {
      expect(() =>
        parseAppConfig(validEnv({ NODE_ENV: 'production', PAYMENT_MODE: 'mock' })),
      ).toThrow(PaymentModeError);
    });
    it('allows mock outside production', () => {
      expect(() =>
        parseAppConfig(validEnv({ NODE_ENV: 'development', PAYMENT_MODE: 'mock' })),
      ).not.toThrow();
    });
    it('allows live in production', () => {
      expect(() =>
        parseAppConfig(validEnv({ NODE_ENV: 'production', PAYMENT_MODE: 'live' })),
      ).not.toThrow();
    });
    it('names the variables in the guard message but never prints values', () => {
      try {
        parseAppConfig(validEnv({ NODE_ENV: 'production', PAYMENT_MODE: 'mock' }));
      } catch (err) {
        expect((err as Error).message).toContain('PAYMENT_MODE');
        expect((err as Error).message).toContain('NODE_ENV');
      }
    });
  });

  describe('missing / malformed variables fail fast with names only', () => {
    it('names missing required variables', () => {
      const bad = validEnv();
      delete bad.KITCHEN_PIN;
      delete bad.SUPABASE_URL;
      try {
        parseAppConfig(bad);
        throw new Error('expected ConfigError');
      } catch (err) {
        expect(err).toBeInstanceOf(ConfigError);
        const message = (err as Error).message;
        expect(message).toContain('KITCHEN_PIN');
        expect(message).toContain('SUPABASE_URL');
      }
    });

    it('never prints secret values in the error message', () => {
      const bad = validEnv({ SUPABASE_SERVICE_ROLE_KEY: 'super-secret-value' });
      delete bad.LOYVERSE_STORE_ID;
      try {
        parseAppConfig(bad);
      } catch (err) {
        expect((err as Error).message).not.toContain('super-secret-value');
      }
    });

    it('rejects a malformed URL', () => {
      const bad = validEnv({ SUPABASE_URL: 'not-a-url' });
      try {
        parseAppConfig(bad);
        throw new Error('expected ConfigError');
      } catch (err) {
        expect(err).toBeInstanceOf(ConfigError);
        expect((err as Error).message).toContain('SUPABASE_URL');
      }
    });

    // Regression for the boot failure: apps/api/.env used empty `VAR=` lines.
    // dotenv parses those to '' (NOT undefined), so a missing/deleted key and
    // an empty string must BOTH fail. This locks the contract that no required
    // var may be given a default or accept an empty value.
    it('rejects empty-string required variables (VAR= lines from an env file)', () => {
      const empty = validEnv({
        SUPABASE_URL: '',
        SUPABASE_SERVICE_ROLE_KEY: '',
        LOYVERSE_ACCESS_TOKEN: '',
        LOYVERSE_STORE_ID: '',
        LOYVERSE_PAYMENT_TYPE_ID: '',
        LOYVERSE_WEBHOOK_TOKEN: '',
        KITCHEN_PIN: '',
      });
      try {
        parseAppConfig(empty);
        throw new Error('expected ConfigError');
      } catch (err) {
        expect(err).toBeInstanceOf(ConfigError);
        const message = (err as Error).message;
        // names-only contract is preserved even when every value is blank
        expect(message).toContain('Check (names only)');
        for (const name of [
          'SUPABASE_URL',
          'SUPABASE_SERVICE_ROLE_KEY',
          'LOYVERSE_ACCESS_TOKEN',
          'LOYVERSE_STORE_ID',
          'LOYVERSE_PAYMENT_TYPE_ID',
          'LOYVERSE_WEBHOOK_TOKEN',
          'KITCHEN_PIN',
        ]) {
          expect(message).toContain(name);
        }
      }
    });

    it('treats a single empty-string value as missing, not as a default', () => {
      const bad = validEnv({ KITCHEN_PIN: '' });
      try {
        parseAppConfig(bad);
        throw new Error('expected ConfigError');
      } catch (err) {
        expect(err).toBeInstanceOf(ConfigError);
        expect((err as Error).message).toContain('KITCHEN_PIN');
      }
    });
  });

  describe('LOYVERSE_SYNC_ON_BOOT (boot-time live catalog sync flag)', () => {
    it('defaults to enabled so a configured boot syncs the live catalog', () => {
      expect(parseAppConfig(validEnv()).loyverseSyncOnBoot).toBe(true);
    });

    it('can be disabled to keep an offline boot from touching the network', () => {
      expect(
        parseAppConfig(validEnv({ LOYVERSE_SYNC_ON_BOOT: 'false' })).loyverseSyncOnBoot,
      ).toBe(false);
    });

    it('fails fast on a malformed value, naming ONLY the variable', () => {
      try {
        parseAppConfig(validEnv({ LOYVERSE_SYNC_ON_BOOT: 'yes' }));
        throw new Error('expected ConfigError');
      } catch (err) {
        expect(err).toBeInstanceOf(ConfigError);
        expect((err as Error).message).toContain('LOYVERSE_SYNC_ON_BOOT');
      }
    });
  });

  describe('LOYVERSE_VARIANT_IDS (optional env fallback for real variant UUIDs)', () => {
    const REAL = 'f91e9222-9af2-4be0-89fc-2f9534e40f9c';

    it('defaults to an empty map and tolerates an empty value offline', () => {
      expect(parseAppConfig(validEnv()).loyverseVariantIds).toEqual({});
      expect(parseAppConfig(validEnv({ LOYVERSE_VARIANT_IDS: '' })).loyverseVariantIds).toEqual({});
    });

    it('parses a JSON object of menu_item_id -> variant UUID', () => {
      const cfg = parseAppConfig(
        validEnv({ LOYVERSE_VARIANT_IDS: JSON.stringify({ 'taco-pastor': REAL }) }),
      );
      expect(cfg.loyverseVariantIds['taco-pastor']).toBe(REAL);
    });

    it('fails fast on malformed JSON with the variable NAME only (never values)', () => {
      for (const bad of ['not-json', '[]', 'null', '{"a":1}']) {
        try {
          parseAppConfig(validEnv({ LOYVERSE_VARIANT_IDS: bad }));
          throw new Error('expected ConfigError');
        } catch (err) {
          expect(err).toBeInstanceOf(ConfigError);
          const message = (err as Error).message;
          expect(message).toContain('LOYVERSE_VARIANT_IDS');
          expect(message).not.toContain(bad);
        }
      }
    });
  });
});
