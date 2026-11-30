import { createHash, timingSafeEqual } from 'node:crypto';
import { DatabaseError, DomainError } from './errors';
import type { PosErrorKind } from './errors';

/**
 * Constant-time string comparison. Hashing first gives fixed-length buffers,
 * so comparing values of different lengths is safe and still constant-time.
 */
export function safeEqual(a: string, b: string): boolean {
  const ha = createHash('sha256').update(a).digest();
  const hb = createHash('sha256').update(b).digest();
  return timingSafeEqual(ha, hb);
}

/**
 * Canonical (hyphenated) UUID shape, case-insensitive. Our id columns are
 * Postgres `uuid`, which raises 22P02 (invalid_text_representation) when an
 * arbitrary string is compared to them. Guarding untrusted ids at the boundary
 * (e.g. the writable Loyverse `order` field) keeps that raw DB error from ever
 * escaping. Being version-agnostic avoids rejecting a valid uuid form.
 */
// Canonical-hyphenated-only is intentional: server-generated ids are always canonical; Postgres would also accept 32-hex no-hyphen, but we treat it as non-UUID fail-closed (a missed echo just falls through to normal POS ingest, acceptable).
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

/** Replace control characters with spaces without embedding a control-char regex. */
const stripControlChars = (value: string): string =>
  Array.from(value)
    .map((char) => {
      const code = char.codePointAt(0) ?? 0;
      return code < 0x20 || code === 0x7f ? ' ' : char;
    })
    .join('');

/**
 * Bound and sanitize untrusted text before it is ever rendered (Loyverse note,
 * tickets, kitchen cards). Strips control characters and caps length.
 */
export function sanitizeText(value: string | null | undefined, maxLength: number): string {
  if (!value) return '';
  return stripControlChars(value).trim().slice(0, maxLength);
}

/** Sanitized, length-bounded text or null (for nullable DB text columns). */
export function boundedTextOrNull(
  value: string | null | undefined,
  maxLength: number,
): string | null {
  const text = sanitizeText(value, maxLength);
  return text.length ? text : null;
}

/**
 * Allowlisted, value-free hint tokens for database/fetch cause errors. We emit
 * one of these static tokens only — never the cause's message, which can carry
 * hosts, connection strings, secrets or PII.
 */
const DB_CAUSE_HINTS: readonly string[] = [
  'fetch failed',
  'ECONNREFUSED',
  'ECONNRESET',
  'ENOTFOUND',
  'ETIMEDOUT',
  'EAI_AGAIN',
  'ENETUNREACH',
  'EHOSTUNREACH',
  'ECONNABORTED',
  'EPIPE',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_HEADERS_TIMEOUT',
  'UND_ERR_SOCKET',
  'CERT_HAS_EXPIRED',
  'SELF_SIGNED_CERT_IN_CHAIN',
  'TimeoutError',
  'AbortError',
];

/** A short, name-like token (code/step). Rejects anything value-shaped. */
function safeDbToken(value: unknown, maxLength = 32): string {
  if (typeof value !== 'string' || value.length === 0 || value.length > maxLength) return '';
  return /^[A-Za-z0-9_:.-]+$/.test(value) ? value : '';
}

/**
 * Redact a thrown cause to a single static hint, walking `cause`/`errors`
 * chains (undici/fetch wraps transport errors). Never returns any part of a
 * message or an arbitrary value: only an allowlisted token, a structured
 * uppercase code, or 'unknown'.
 */
function redactDbCause(cause: unknown): string {
  const seen = new Set<unknown>();
  const nodes: unknown[] = [];
  const stack: unknown[] = [cause];
  while (stack.length > 0 && nodes.length < 16) {
    const node = stack.pop();
    if (node === null || typeof node !== 'object' || seen.has(node)) continue;
    seen.add(node);
    nodes.push(node);
    const n = node as { cause?: unknown; errors?: unknown };
    if (n.cause) stack.push(n.cause);
    if (Array.isArray(n.errors)) for (const e of n.errors) stack.push(e);
  }

  // 1. Structured system/PostgREST code: a short uppercase name-like token.
  for (const node of nodes) {
    const code = (node as { code?: unknown }).code;
    if (typeof code === 'string' && /^[A-Z0-9_]{1,32}$/.test(code)) return code;
  }
  // 2. A known static phrase/token inside any message (emit the token only).
  for (const node of nodes) {
    const message = (node as { message?: unknown }).message;
    if (typeof message !== 'string') continue;
    for (const hint of DB_CAUSE_HINTS) {
      if (message.includes(hint)) return hint;
    }
  }
  // 3. A known error type name.
  for (const node of nodes) {
    const name = (node as { name?: unknown }).name;
    if (typeof name === 'string' && DB_CAUSE_HINTS.includes(name)) return name;
  }
  return 'unknown';
}

/**
 * A short, safe tag for logging an error: names/codes/labels only, never the
 * message, values, secrets, PII or stack. For DatabaseError it adds the failing
 * DB step label plus the dbCode (e.g. 42501 / PGRST205) or — when there is no
 * dbCode — a redacted cause hint (e.g. ECONNREFUSED / fetch failed).
 */
export function safeErrorTag(err: unknown): string {
  if (err instanceof DatabaseError) {
    const parts = [`${err.name}:${err.code}`];
    const step = safeDbToken(err.step, 48);
    if (step) parts.push(`step=${step}`);
    if (err.dbCode !== undefined && err.dbCode !== '') {
      parts.push(`dbCode=${safeDbToken(err.dbCode) || 'redacted'}`);
    } else {
      parts.push(`cause=${redactDbCause(err.cause)}`);
    }
    return parts.join(' ');
  }
  if (err instanceof DomainError) return `${err.name}:${err.code}`;
  if (err instanceof Error) return err.name;
  return 'NonError';
}

/**
 * Allowlisted POS error kind tokens (names only). `satisfies` keeps this in sync
 * with the PosErrorKind union; anything value-shaped is dropped, so a secret,
 * token, store id, header or cause detail can never reach the logs.
 */
const POS_ERROR_KINDS = [
  'auth',
  'rate_limit',
  'unavailable',
  'invalid_request',
  'unknown',
] as const satisfies readonly PosErrorKind[];

/** Optional kind tag for POS errors, used only in diagnostics (no raw detail). */
export function safeErrorKind(err: unknown): string {
  const kind = (err as { kind?: unknown } | null)?.kind;
  return typeof kind === 'string' && POS_ERROR_KINDS.some((allowed) => allowed === kind)
    ? kind
    : '';
}
