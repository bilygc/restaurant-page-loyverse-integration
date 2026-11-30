import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module';
import {
  APP_CONFIG,
  DATABASE,
  LOYVERSE_HTTP,
  PAYMENT_GATEWAY,
  POS_GATEWAY,
  SUPABASE_CLIENT,
  X_WEBHOOK_TOKEN_HEADER,
} from '../common/tokens';
import { OutboxWorker } from '../outbox/outbox.worker';
import {
  FakeHttpClient,
  FakePaymentGateway,
  FakePosGateway,
  InMemoryDatabase,
  makeConfig,
  newItem,
  newOrder,
} from '../testing/fakes';

/**
 * SPLIT-SCREEN decision (2026-11-22): POS ingestion is DISABLED. There is no
 * receipts.update webhook controller and no receipt poller, so a POS receipt
 * can never become one of our orders. This builds the FULL AppModule (every
 * external boundary faked) and proves the webhook routes are not registered,
 * no POS row is written, and the outbox (web -> Loyverse receipt) is still
 * wired. The former controller-level token/echo tests were removed together
 * with the disabled endpoint.
 */
describe('POS ingestion is DISABLED (split-screen: /cocina is web-only)', () => {
  let app: INestApplication;
  let db: InMemoryDatabase;
  let pos: FakePosGateway;

  beforeEach(async () => {
    db = new InMemoryDatabase();
    pos = new FakePosGateway();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(APP_CONFIG)
      .useValue(makeConfig())
      .overrideProvider(DATABASE)
      .useValue(db)
      .overrideProvider(SUPABASE_CLIENT)
      .useValue({})
      .overrideProvider(LOYVERSE_HTTP)
      .useValue(new FakeHttpClient())
      .overrideProvider(POS_GATEWAY)
      .useValue(pos)
      .overrideProvider(PAYMENT_GATEWAY)
      .useValue(new FakePaymentGateway())
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  const webhookRoutes = [
    '/loyverse/webhooks/receipts',
    '/loyverse/webhooks/receipts/some-token',
    '/loyverse/webhook',
    '/loyverse/webhook/some-token',
  ];

  it.each(webhookRoutes)('does not register POST %s (404), even with a token', async (path) => {
    const res = await request(app.getHttpServer())
      .post(path)
      .set(X_WEBHOOK_TOKEN_HEADER, 'unguessable-url-token')
      .send({ receipt_number: 'R-POS-1' })
      .expect(404);
    expect(JSON.stringify(res.body)).not.toContain('received');
  });

  it('writes NO POS order and makes NO receipt fetch on a webhook hit', async () => {
    await request(app.getHttpServer())
      .post('/loyverse/webhooks/receipts?token=unguessable-url-token')
      .send({ receipt_number: 'R-POS-1' })
      .expect(404);
    expect(db.orders.size).toBe(0);
    expect(pos.createCalls).toHaveLength(0);
    expect(pos.findCalls).toHaveLength(0);
  });

  it('still wires the outbox (POS_GATEWAY + OutboxWorker) for web orders', async () => {
    expect(app.get(POS_GATEWAY)).toBe(pos);
    expect(app.get(OutboxWorker)).toBeDefined();
    // Web orders (the only origin on the board) still reach the DB and outbox.
    const { order } = await db.insertOrder(newOrder(), [newItem()]);
    expect(order.origin).toBe('web');
  });
});
