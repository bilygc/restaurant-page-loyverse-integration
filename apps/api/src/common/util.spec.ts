import { describe, expect, it } from 'vitest';
import { DatabaseError, NotFoundError, PosGatewayError } from './errors';
import { isUuid, safeEqual, safeErrorKind, safeErrorTag, sanitizeText } from './util';

describe('safeEqual (constant-time secret comparison)', () => {
  it('matches equal secrets', () => {
    expect(safeEqual('kitchen-pin', 'kitchen-pin')).toBe(true);
  });
  it('rejects different secrets, including different lengths', () => {
    expect(safeEqual('kitchen-pin', 'kitchen-pim')).toBe(false);
    expect(safeEqual('short', 'a-much-longer-secret')).toBe(false);
    expect(safeEqual('', '')).toBe(true);
  });
});

describe('isUuid (guards untrusted ids before a uuid column lookup)', () => {
  it('accepts canonical hyphenated UUIDs, case-insensitively', () => {
    expect(isUuid('123e4567-e89b-42d3-a456-426614174000')).toBe(true);
    expect(isUuid('123E4567-E89B-42D3-A456-426614174000')).toBe(true);
    expect(isUuid('00000000-0000-0000-0000-000000000000')).toBe(true);
  });

  it('rejects anything that could raise Postgres 22P02', () => {
    for (const bad of [
      null,
      undefined,
      42,
      {},
      '',
      '123',
      'Order 42',
      'web-1',
      'some-id',
      '123e4567e89b42d3a456426614174000', // no hyphens
      '123e4567-e89b-42d3-a456-42661417400', // too short
      '123e4567-e89b-42d3-a456-4266141740000', // too long
      '123e4567-e89b-42d3-a456-42661417400g', // non-hex
      '{123e4567-e89b-42d3-a456-426614174000}',
    ]) {
      expect(isUuid(bad)).toBe(false);
    }
  });
});

describe('sanitizeText (untrusted text bounding)', () => {
  it('strips control characters and bounds length', () => {
    expect(sanitizeText('a\u0000b\u001fc', 10)).toBe('a b c');
    expect(sanitizeText('x'.repeat(50), 8)).toHaveLength(8);
    expect(sanitizeText(null, 10)).toBe('');
    expect(sanitizeText('  hello  ', 20)).toBe('hello');
  });
});

describe('safeErrorTag (names-only error diagnostics)', () => {
  it('keeps the plain name:code tag for non-database domain errors', () => {
    expect(safeErrorTag(new NotFoundError())).toBe('NotFoundError:NOT_FOUND');
    expect(safeErrorTag(new TypeError('boom'))).toBe('TypeError');
  });

  it('returns NonError for non-Error values', () => {
    expect(safeErrorTag(null)).toBe('NonError');
    expect(safeErrorTag(undefined)).toBe('NonError');
    expect(safeErrorTag('oops')).toBe('NonError');
    expect(safeErrorTag(42)).toBe('NonError');
  });

  it('includes the DB step label and dbCode for a DatabaseError', () => {
    const err = new DatabaseError('insertOrder failed', '42501', undefined, 'insertOrder');
    expect(safeErrorTag(err)).toBe('DatabaseError:DATABASE step=insertOrder dbCode=42501');
  });

  it('surfaces RLS / schema-cache / unique codes so they can be distinguished', () => {
    expect(
      safeErrorTag(new DatabaseError('x', 'PGRST205', undefined, 'insertWebhookEvent')),
    ).toContain('dbCode=PGRST205');
    expect(
      safeErrorTag(new DatabaseError('x', '23505', undefined, 'insertWebhookEvent')),
    ).toContain('dbCode=23505');
  });

  it('redacts a thrown connection cause to a static hint when dbCode is absent', () => {
    const err = new DatabaseError(
      'insertWebhookEvent failed',
      undefined,
      new Error('connect ECONNREFUSED 127.0.0.1:54322'),
      'insertWebhookEvent',
    );
    const tag = safeErrorTag(err);
    expect(tag).toContain('step=insertWebhookEvent');
    expect(tag).toContain('cause=ECONNREFUSED');
    expect(tag).not.toContain('127.0.0.1');
    expect(tag).not.toContain('54322');
    expect(tag).not.toContain('connect');
  });

  it('walks a fetch cause chain and prefers the structured network code', () => {
    const inner = Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:54321'), {
      code: 'ECONNREFUSED',
    });
    const outer = Object.assign(new TypeError('fetch failed'), { cause: inner });
    const tag = safeErrorTag(new DatabaseError('x', undefined, outer, 'getOrderById'));
    expect(tag).toContain('cause=ECONNREFUSED');
  });

  it('recognizes a bare "fetch failed" TypeError', () => {
    const tag = safeErrorTag(
      new DatabaseError('x', undefined, new TypeError('fetch failed'), 'getOrderByReceiptNumber'),
    );
    expect(tag).toContain('cause=fetch failed');
  });

  it('handles empty causes without emitting undefined/null/empty detail', () => {
    const tag = safeErrorTag(new DatabaseError('returned no data'));
    expect(tag).toBe('DatabaseError:DATABASE cause=unknown');
    expect(tag).not.toContain('undefined');
    expect(tag).not.toContain('null');
  });

  it('handles non-object / partial causes safely', () => {
    for (const cause of ['a string', 7, {}, { message: null }, { cause: null }]) {
      const tag = safeErrorTag(new DatabaseError('x', undefined, cause, 'insertOrderItems'));
      expect(tag).toContain('DatabaseError:DATABASE');
      expect(tag).toContain('cause=');
      expect(tag).not.toContain('undefined');
    }
  });

  it('never leaks secret/value-laden messages or malformed dbCodes', () => {
    const tag = safeErrorTag(
      new DatabaseError(
        'x',
        undefined,
        new Error('postgres://user:s3cr3t@db.internal:5432/orders'),
        'markWebhookEventProcessed',
      ),
    );
    expect(tag).not.toContain('s3cr3t');
    expect(tag).not.toContain('postgres');
    expect(tag).not.toContain('@');
    expect(tag).toContain('cause=unknown');

    const badCode = safeErrorTag(new DatabaseError('x', 'PGRST205\nsecret=leak'));
    expect(badCode).toBe('DatabaseError:DATABASE dbCode=redacted');
    expect(badCode).not.toContain('secret');
    expect(badCode).not.toContain('\n');
  });

  it('never includes the free-form error message (may carry ids/values)', () => {
    const err = new DatabaseError(
      'insertOrder failed for order 8abc1234',
      '42501',
      undefined,
      'insertOrder',
    );
    const tag = safeErrorTag(err);
    expect(tag).not.toContain('8abc1234');
    expect(tag).not.toContain('for order');
  });
});

describe('safeErrorKind (names-only POS diagnostics)', () => {
  it('emits only the allowlisted PosErrorKind values', () => {
    for (const kind of [
      'auth',
      'rate_limit',
      'unavailable',
      'invalid_request',
      'unknown',
    ] as const) {
      expect(safeErrorKind(new PosGatewayError('x', kind))).toBe(kind);
      expect(safeErrorKind({ kind })).toBe(kind);
    }
  });

  it('never leaks a value-shaped / secret-laden kind or a raw error detail', () => {
    for (const err of [
      { kind: 'Bearer sk_live_secret' },
      { kind: 'store-1' },
      { kind: 'postgres://user:pw@db.internal' },
      { kind: 'X-Kitchen-Pin: 1234' },
      { kind: 42 },
      { kind: null },
      new Error('connect ECONNREFUSED 127.0.0.1:54322'),
      null,
      undefined,
      'oops',
    ]) {
      expect(safeErrorKind(err)).toBe('');
    }
  });
});
