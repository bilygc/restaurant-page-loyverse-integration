# restaurant-platform

Online-ordering platform for a restaurant. Monorepo with Next.js storefront (`apps/web`), NestJS API (`apps/api`), shared Zod schemas/types (`packages/shared`), and local Supabase Postgres (`supabase/`).

> **POC status:** harness built and security-cleared (code-review CLEAR, 0 High). **Gate CLOSED**: web-order delivery to Loyverse KDS is **unvalidated** until human test H2 is recorded with real-device evidence. See `docs/adr/0001-loyverse-poc-and-kitchen-screen.md`.

## Architecture (plan.md §1)

```mermaid
flowchart LR
    Customer[Customer / Browser] --> Web["Next.js — :3001<br/>Menu · Cart · Checkout · /cocina (WEB ORDERS ONLY)"]
    Web --> API["NestJS — :3000<br/>API · Loyverse"]
    API --> DB[("Supabase Postgres<br/>local :54322")]
    API --> Stripe["Stripe<br/>stubbed (mock gateway)"]
    API --> Loyverse["Loyverse<br/>sales registry (receipts only)"]
```

> **Split-screen (2026-11-22):** `/cocina` shows **WEB ORDERS ONLY**; POS stays in the **Loyverse KDS on its own screen**. No unified board, no POS ingestion. See `plan.md` §9 and the ADR.

Request flow: `Browser → Next.js (:3001) → NestJS (:3000) → Supabase Postgres`, with the API creating receipts in Loyverse (sales registry only). Web orders reach `/cocina` from our DB without depending on Loyverse. Stripe is **fully stubbed** via `MockPaymentGateway` and the Resend module is **not wired** — neither is needed for the local POC.

> NestJS runs on its default **Express** platform. Stripe webhooks need the **raw request body** for signature verification, so `main.ts` enables `rawBody`.

**Ports (local POC):** API **3000**, Web **3001**. They must differ — `next dev` defaults to 3000 and collides with the API.

## Repository layout

```
apps/api/          NestJS API — orders, payments (mock), menu, loyverse, kitchen
apps/web/          Next.js storefront + /cocina kitchen screen
packages/shared/   @restaurant/shared — Zod schemas, types, money helpers, order state machine
supabase/          Migrations + seed.sql + local DB notes
docs/              POC runbook, env reference, test hooks, ADRs
docs/adr/          Architecture Decision Records
```

npm workspaces: `["apps/*", "packages/*"]`. Node **>= 20** (see `.nvmrc`).

## Run fully locally (POC, no cloud)

No Vercel, Render, cloud Supabase, Stripe, or Resend needed. Everything runs on your machine.

### Prerequisites

- Node 20 (`nvm use`), npm, **Docker** (required by the local Supabase stack)
- Supabase CLI:

```bash
npm i -g supabase   # or: brew install supabase/tap/supabase
```

### 1. Install dependencies

```bash
nvm use
npm ci
```

### 2. Start local Supabase + apply schema + regenerate types

```bash
supabase start
# Prints local credentials: API gateway :54321, Postgres :54322, Studio :54323,
# plus local anon + service_role keys. Studio: http://127.0.0.1:54323

supabase db reset   # applies supabase/migrations/* + seed.sql (LOCAL DATA ONLY, destructive to local data)
supabase gen types typescript --local > packages/shared/src/db/database.types.ts
```

`supabase db reset` re-seeds the 3 `loyverse_item_mappings` rows, which contain **placeholder variant UUIDs**. For real-device tests H1–H5/H7, replace them in `supabase/seed.sql` with variant IDs from the Loyverse **test account** and re-run `supabase db reset`. Void test receipts afterwards.

### 3. Environment files

The API loads **root `.env` first (authoritative) + `apps/api/.env` second** (`ConfigModule`), resolved from **absolute repo-root-anchored paths** — loading never depends on the working directory, so `npm -w` (cwd `apps/api`) behaves the same as root. Real `process.env` values always win over both files. Both `.env.example` files ship **bootable non-empty dummy defaults**, so a straight copy boots offline with no fill-in; put real credentials in the root `.env` (or process env on Render). Boot is validated with Zod (fail-fast, names only — never values). The web app reads **`apps/web/.env.local`**.

Create root `.env` (copy from `.env.example`):

| Name | Example value (local) | Purpose |
|------|----------------------|---------|
| `NODE_ENV` | `development` | Must stay `development` locally (mock payments forbidden in prod) |
| `PORT` | `3000` | API listen port |
| `PAYMENT_MODE` | `mock` | POC only; `MockPaymentGateway`, no money moves |
| `WEB_APP_ORIGIN` | `http://localhost:3001` | CORS allow-list |
| `SUPABASE_URL` | `http://127.0.0.1:54321` | From `supabase start` output |
| `SUPABASE_SERVICE_ROLE_KEY` | `<printed-by-supabase-start>` | From `supabase start` output |
| `LOYVERSE_ACCESS_TOKEN` | `dummy-local-token` | Dummy works offline (see below) |
| `LOYVERSE_STORE_ID` | `dummy-store-id` | Dummy works offline |
| `LOYVERSE_PAYMENT_TYPE_ID` | `dummy-payment-type-id` | Dummy works offline |
| `LOYVERSE_WEBHOOK_TOKEN` | `pick-a-long-random-string` | Legacy only — webhook REMOVED (404 per split-screen 2026-11-22). Do not register; safe to leave unset |
| `KITCHEN_PIN` | `1234` (min 4 chars) | Entered at runtime via `X-Kitchen-Pin` |

Create `apps/web/.env.local` (copy from `apps/web/.env.example`):

| Name | Value (local) | Purpose |
|------|--------------|---------|
| `NEXT_PUBLIC_API_URL` | `http://localhost:3000` | **API base URL — must be 3000, not 3001.** (Note: `apps/web/.env.example` still shows the stale value `http://localhost:3001`; use `3000`.) |
| `NEXT_PUBLIC_PAYMENT_MODE` | `mock` | UI-only flag; shows "Simular pago" button |

> **Offline note:** all `LOYVERSE_*` boot checks accept any non-empty string — dummy values boot fine with no network validation at startup. **Stripe (`STRIPE_*`) and Resend (`RESEND_*`) are NOT needed** for the local POC (mock gateway; notifications module not wired). `NEXT_PUBLIC_SUPABASE_*` in the web example are unread placeholders; the PIN is entered at runtime, never bundled (`NEXT_PUBLIC_KITCHEN_PIN` must not exist).

### 4. Build shared package first

```bash
npm run build -w @restaurant/shared   # required before the API; root `npm run build` builds shared + api
```

If you see "shared dist missing" / unresolvable `@restaurant/shared` errors, re-run this step (also after regenerating DB types).

### 5. Start the API (:3000) and check health

```bash
npm run start:dev -w @restaurant/api
curl http://localhost:3000/health   # -> { "status": "ok" }
```

### 6. Start the web app (:3001)

In a second terminal (API stays running):

```bash
npm run dev -w web -- -p 3001
```

The web app calls the API via same-origin `/api` proxy routes, so there is no CORS issue.

### 7. Open the POC

- Storefront: `http://localhost:3001`
- Kitchen screen: `http://localhost:3001/cocina` (enter `KITCHEN_PIN` when prompted; audio chime unlocks on the PIN-submit tap)

### 8. Run tests

```bash
npm test   # 133 tests, all faked — no network, no Supabase, no Loyverse calls
```

### 9. Offline Loyverse options (no test account needed)

- **(a) Dummy env (default):** with dummy `LOYVERSE_*` values, web orders still persist and appear on `/cocina`; receipt creation jobs queue in the outbox and retry with backoff. Proves "a paid order is never lost to a Loyverse failure" (flow D / H6/H8).
- **(b) Local stub:** point `LOYVERSE_API_BASE_URL` at a local stub implementing `POST /receipts` + `GET /receipts/{n}` to observe the happy path without Loyverse cloud.
- **(c) Real test account:** only needed for real-device tests H1, H2, H5-web, H7-web. Web-order delivery to Loyverse KDS is **unvalidated** until H2 is recorded with real-device evidence in the ADR. H3/H4/H5-POS/H8-POS are **OUT OF SCOPE** per the split-screen decision (2026-11-22) — no POS ingestion is tested.
- **Webhook — REMOVED per split-screen (2026-11-22).** All `/loyverse/webhook*` routes return **404** (proven by `apps/api/src/loyverse/webhook.e2e.spec.ts`). Do not run the curl below; do not register a URL. POS stays in the Loyverse KDS.

```bash
# REMOVED — returns 404. Do not run:
# curl -X POST 'http://localhost:3000/loyverse/webhooks/receipts?token=<LOYVERSE_WEBHOOK_TOKEN>' \
  -H 'Content-Type: application/json' \
  -d '{"receipt_number":"R-123"}'
# Equivalent: -H 'X-Webhook-Token: <LOYVERSE_WEBHOOK_TOKEN>'
```

### 10. Troubleshooting

| Symptom | Fix |
|---------|-----|
| `EADDRINUSE :3000` / web won't start | API and web both default to 3000. Start web explicitly with `-p 3001`: `npm run dev -w web -- -p 3001`. |
| `supabase start` fails | Docker must be running on the host. Verify with `docker info`. |
| `shared dist missing` / `@restaurant/shared` unresolvable | `npm run build -w @restaurant/shared` (must precede API build; also after type regen). |
| API exits at boot naming a variable | Zod fail-fast: the named env var is missing/invalid. Check root `.env` + `apps/api/.env`; `KITCHEN_PIN` needs ≥ 4 chars. Historical cause (now guarded): an `apps/api/.env` full of empty `VAR=` lines used to shadow a populated root `.env` when `npm -w` ran with cwd `apps/api` — paths are now absolute and root `.env` is authoritative (first definition wins), so empty lines can no longer shadow it. |
| Web orders fail / wrong API | `NEXT_PUBLIC_API_URL` must be `http://localhost:3000` (the example file's `3001` is stale). Restart `next dev` after changing `.env.local` (public vars inline at build/start). |
| Receipt not in back office (dummy env) | Expected offline: check outbox job status / `sync_status` in DB; order row must still exist and show on `/cocina` (H6). |

## Scripts

```bash
npm run build      # build packages/shared, then apps/api
npm run typecheck  # tsc --noEmit for both workspaces
npm run lint       # eslint (flat config at repo root)
npm run format     # prettier --write .
npm test           # 133 tests, all faked
```

There is no root `dev` script — start API and web separately per steps 5–6 above.

## Environment

Copy `.env.example` → `.env` (root), `apps/api/.env.example` → `apps/api/.env`, `apps/web/.env.example` → `apps/web/.env.local`. A straight copy boots offline (both API examples ship non-empty dummy defaults; root `.env` wins on conflicts). After copying the web file, set `NEXT_PUBLIC_API_URL` to `http://localhost:3000` (the example still shows `3001`, see §3). **Never commit real values.** Full variable reference (names only): `docs/POC_ENV.md`. `PAYMENT_MODE=mock` is for the POC only and must not be used in production (plan.md §9.5).

## Invariants (enforced in code)

- Money is integer centavos; the server owns prices.
- Stripe is stubbed in POC (`MockPaymentGateway`); no Stripe webhooks in local run.
- A paid order is never lost to a Loyverse/Resend failure.
- No secrets or PII in code or logs; untrusted customer text is escaped and length-bounded.

## POC (plan.md §9) — Loyverse + kitchen screen (web-only)

- Decision + H-status: `docs/adr/0001-loyverse-poc-and-kitchen-screen.md` (in-scope: H1, H2, H5-web, H6, H7-web, H8-web echo — PENDING human real-device test except H6/H8 logic covered by automated tests, human confirmation pending; **OUT OF SCOPE per split-screen 2026-11-22: H3, H4, H5-POS, H8-POS — no POS ingestion, no unified board**).
- Env reference (names only): `docs/POC_ENV.md`. Human test hooks: `docs/POC_TEST_HOOKS.md`. Local run + tablet steps + failure table: `docs/POC_RUNBOOK.md`. Schema runbook: `supabase/POC_SCHEMA_NOTES.md`.

Known limitations: KDS premise unvalidated (H2); **POS orders stay in the Loyverse KDS on its own screen — `/cocina` is web-only, no unified board (split-screen 2026-11-22)**; POS ingestion (webhook/poller) disabled; free-plan sales-history cap; single-instance scheduler; static menu pricelist; no `POST /orders` idempotency. Full list in the ADR.
