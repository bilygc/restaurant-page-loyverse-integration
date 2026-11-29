import { describe, expect, it, vi } from 'vitest';
import { DatabaseError, ValidationError } from '../common/errors';
import { makeSupabaseClientMock, newItem, newOrder } from '../testing/fakes';
import type { WebhookEventPayload } from './database.port';
import { SupabaseDatabase } from './supabase.database';

/** Realistic uuid fixture: orders.id / *.order_id are uuid PK/FK columns. */
const VALID_UUID = '123e4567-e89b-42d3-a456-426614174000';
/** Real test-account Loyverse variant UUID (never production). */
const REAL_VARIANT = 'f91e9222-9af2-4be0-89fc-2f9534e40f9c';

describe('SupabaseDatabase boundary (Postgres/Supabase failures)', () => {
  it('translates a connection failure into a typed DatabaseError, never a raw error', async () => {
    const db = new SupabaseDatabase(makeSupabaseClientMock(['throw']));
    await expect(db.insertOrder(newOrder(), [newItem()])).rejects.toBeInstanceOf(DatabaseError);
    try {
      await new SupabaseDatabase(makeSupabaseClientMock(['throw'])).insertOrder(newOrder(), [
        newItem(),
      ]);
    } catch (err) {
      expect(err).toBeInstanceOf(DatabaseError);
      expect((err as Error).message).not.toContain('ECONNREFUSED');
      expect((err as Error).message).not.toContain('54322');
    }
  });

  it('does not throw an unhandled/raw error out to its caller', async () => {
    const db = new SupabaseDatabase(
      makeSupabaseClientMock([{ data: null, error: { code: '42P01' } }]),
    );
    // schema drift (missing table) is translated, not surfaced as a raw Postgrest error
    const result = db.getOrderById(VALID_UUID).catch((err: unknown) => err);
    expect(await result).toBeInstanceOf(DatabaseError);
  });

  it('treats a UNIQUE violation on webhook events as an idempotent duplicate (H8)', async () => {
    const client = makeSupabaseClientMock([
      { data: null, error: { code: '23505' } },
      {
        data: [
          {
            id: 'evt-1',
            receipt_number: 'R-1',
            payload: {},
            processed: false,
            created_at: '2026-11-15T12:00:00.000Z',
            updated_at: '2026-11-15T12:00:00.000Z',
          },
        ],
        error: null,
      },
    ]);
    const db = new SupabaseDatabase(client);
    const result = await db.insertWebhookEventIfAbsent('R-1', {});
    expect(result.inserted).toBe(false);
    expect(result.event.receipt_number).toBe('R-1');
  });

  it('rejects a nullish payload with a typed DatabaseError (NOT NULL invariant)', async () => {
    const db = new SupabaseDatabase(makeSupabaseClientMock(['throw']));
    // Types erase at runtime: an untyped caller could still pass null/undefined.
    // Stop it at the boundary with a typed error, never a raw/translated DB error.
    for (const bad of [null, undefined]) {
      const err = await db
        .insertWebhookEventIfAbsent('R-1', bad as unknown as WebhookEventPayload)
        .catch((e: unknown) => e);
      expect(err).toBeInstanceOf(DatabaseError);
      expect((err as Error).message).toContain('payload must not be null');
    }
  });

  it('run() preserves dbCode, cause and the step label on the typed DatabaseError', async () => {
    // PostgREST error path: dbCode (RLS 42501 / schema-cache PGRST205) + step.
    const withCode = new SupabaseDatabase(
      makeSupabaseClientMock([{ data: null, error: { code: '42501' } }]),
    );
    const codeErr = await withCode.getOrderById(VALID_UUID).catch((e: unknown) => e);
    expect(codeErr).toBeInstanceOf(DatabaseError);
    expect((codeErr as DatabaseError).dbCode).toBe('42501');
    expect((codeErr as DatabaseError).step).toBe('getOrderById');

    // Thrown connection path: cause preserved, dbCode absent, step labelled.
    const thrown = new SupabaseDatabase(makeSupabaseClientMock(['throw']));
    const causeErr = await thrown.insertOrder(newOrder(), [newItem()]).catch((e: unknown) => e);
    expect(causeErr).toBeInstanceOf(DatabaseError);
    expect((causeErr as DatabaseError).cause).toBeInstanceOf(Error);
    expect((causeErr as DatabaseError).dbCode).toBeUndefined();
    expect((causeErr as DatabaseError).step).toBe('insertOrder');
  });

  it('keeps 23505 idempotent dedup via isUniqueViolation (not a fault)', () => {
    expect(new DatabaseError('x', '23505').isUniqueViolation()).toBe(true);
    expect(new DatabaseError('x', '42501').isUniqueViolation()).toBe(false);
    expect(new DatabaseError('x').isUniqueViolation()).toBe(false);
  });

  it('never sends a non-UUID id to a uuid column (getOrderById 22P02 guard)', async () => {
    const db = new SupabaseDatabase(makeSupabaseClientMock(['throw']));
    // A non-UUID cannot match orders.id: return null WITHOUT a query, so no
    // 22P02 (invalid_text_representation) is ever raised as a DatabaseError.
    for (const bad of ['not-a-uuid', '123', 'Order 42', '', 'web-1']) {
      await expect(db.getOrderById(bad)).resolves.toBeNull();
    }
  });

  it('applies the same 22P02 guard to getOrderWithItems (uuid order_id)', async () => {
    const db = new SupabaseDatabase(makeSupabaseClientMock(['throw']));
    await expect(db.getOrderWithItems('not-a-uuid')).resolves.toBeNull();
  });

  const writeGuardCases: ReadonlyArray<{
    name: string;
    call: (db: SupabaseDatabase) => Promise<unknown>;
  }> = [
    { name: 'updateOrder', call: (db) => db.updateOrder('not-a-uuid', {}) },
    {
      name: 'enqueueCreateReceiptJob',
      call: (db) => db.enqueueCreateReceiptJob('not-a-uuid', new Date()),
    },
    { name: 'updateOutboxJob', call: (db) => db.updateOutboxJob('not-a-uuid', {}) },
    {
      name: 'markWebhookEventProcessed',
      call: (db) => db.markWebhookEventProcessed('not-a-uuid'),
    },
  ];

  it.each(writeGuardCases)(
    'rejects a non-UUID id in $name with a typed ValidationError, never 22P02',
    async ({ call }) => {
      // A throw-scripted client surfaces any issued query as a DatabaseError, so
      // a ValidationError (and never a DatabaseError) proves assertUuidId rejects
      // at the boundary before touching the uuid column. The `from` spy asserts
      // the same directly: no client query is issued at all.
      const client = makeSupabaseClientMock(['throw']);
      const from = vi.spyOn(client, 'from');
      const db = new SupabaseDatabase(client);
      const err = await call(db).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(ValidationError);
      expect(err).not.toBeInstanceOf(DatabaseError);
      expect(from).not.toHaveBeenCalled();
      from.mockRestore();
    },
  );

  describe('getLoyverseItemMappings (menu -> real variant UUID lookup)', () => {
    it('maps rows to the slim menu-item -> variant-id shape', async () => {
      const db = new SupabaseDatabase(
        makeSupabaseClientMock([
          {
            data: [
              {
                id: VALID_UUID,
                menu_item_id: 'taco-pastor',
                loyverse_variant_id: 'f91e9222-9af2-4be0-89fc-2f9534e40f9c',
                reference_variant_id: VALID_UUID,
                created_at: '2026-11-15T12:00:00.000Z',
                updated_at: '2026-11-15T12:00:00.000Z',
              },
            ],
            error: null,
          },
        ]),
      );
      expect(await db.getLoyverseItemMappings()).toEqual([
        { menuItemId: 'taco-pastor', loyverseVariantId: 'f91e9222-9af2-4be0-89fc-2f9534e40f9c' },
      ]);
    });

    it('translates a connection failure into a typed DatabaseError, never a raw error', async () => {
      const db = new SupabaseDatabase(makeSupabaseClientMock(['throw']));
      const err = await db.getLoyverseItemMappings().catch((e: unknown) => e);
      expect(err).toBeInstanceOf(DatabaseError);
      expect((err as DatabaseError).step).toBe('getLoyverseItemMappings');
      expect((err as Error).message).not.toContain('ECONNREFUSED');
      expect((err as Error).message).not.toContain('54322');
    });

    it('does not throw an unhandled/raw error out to its caller on a PostgREST error', async () => {
      const db = new SupabaseDatabase(
        makeSupabaseClientMock([{ data: null, error: { code: '42P01' } }]),
      );
      const err = await db.getLoyverseItemMappings().catch((e: unknown) => e);
      expect(err).toBeInstanceOf(DatabaseError);
      expect((err as DatabaseError).dbCode).toBe('42P01');
    });
  });

  describe('upsertLoyverseItemMappings (boot-time live catalog write)', () => {
    it('upserts by menu_item_id and supplies the NOT NULL reference_variant_id column', async () => {
      const client = makeSupabaseClientMock([{ data: [{ id: VALID_UUID }], error: null }]);
      // The chainable mock returns the same builder for every query method.
      // Cast via `unknown` to a shape with a concrete `upsert` key so vi.spyOn
      // can wrap it (the generated supabase type is overloaded/structural).
      const builder = client.from('loyverse_item_mappings') as unknown as {
        upsert: (...args: unknown[]) => unknown;
      };
      const upsertSpy = vi.spyOn(builder, 'upsert');
      const db = new SupabaseDatabase(client);
      await expect(
        db.upsertLoyverseItemMappings([
          { menuItemId: 'taco-pastor', loyverseVariantId: REAL_VARIANT },
        ]),
      ).resolves.toBeUndefined();
      expect(upsertSpy).toHaveBeenCalledWith(
        [
          {
            menu_item_id: 'taco-pastor',
            loyverse_variant_id: REAL_VARIANT,
            reference_variant_id: REAL_VARIANT,
          },
        ],
        { onConflict: 'menu_item_id' },
      );
      upsertSpy.mockRestore();
    });

    it('does not hit the DB for an empty mapping list', async () => {
      const client = makeSupabaseClientMock([]);
      const from = vi.spyOn(client, 'from');
      const db = new SupabaseDatabase(client);
      await db.upsertLoyverseItemMappings([]);
      expect(from).not.toHaveBeenCalled();
      from.mockRestore();
    });

    it('translates a connection failure into a typed DatabaseError, never a raw error', async () => {
      const db = new SupabaseDatabase(makeSupabaseClientMock(['throw']));
      const err = await db
        .upsertLoyverseItemMappings([
          { menuItemId: 'taco-pastor', loyverseVariantId: REAL_VARIANT },
        ])
        .catch((e: unknown) => e);
      expect(err).toBeInstanceOf(DatabaseError);
      expect((err as DatabaseError).step).toBe('upsertLoyverseItemMappings');
      expect((err as Error).message).not.toContain('ECONNREFUSED');
      expect((err as Error).message).not.toContain('54322');
    });

    it('translates a PostgREST schema-drift error (42P01) into a typed DatabaseError', async () => {
      const db = new SupabaseDatabase(
        makeSupabaseClientMock([{ data: null, error: { code: '42P01' } }]),
      );
      const err = await db
        .upsertLoyverseItemMappings([
          { menuItemId: 'taco-pastor', loyverseVariantId: REAL_VARIANT },
        ])
        .catch((e: unknown) => e);
      expect(err).toBeInstanceOf(DatabaseError);
      expect((err as DatabaseError).dbCode).toBe('42P01');
    });
  });
});
