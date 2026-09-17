# Ads Tracker

Internal ads tracking and reconciliation system defined by `PRD_Ads_Tracker_V1.md`.

The repository currently contains **Phase 1 — Foundation only**. Master data, website import, attribution workflows, snapshots, and reporting are intentionally not implemented yet.

## Prerequisites

- Node.js 24+
- pnpm 12+
- Docker with Compose, or an accessible PostgreSQL instance

## Local setup

1. Copy `.env.example` to `.env.local` and replace `BETTER_AUTH_SECRET` with a random value of at least 32 characters.
2. Start PostgreSQL: `docker compose up -d postgres`.
3. Install dependencies: `pnpm install`.
4. Apply migrations: `pnpm db:migrate`.
5. Create the first administrator: `pnpm auth:create-admin --email admin@example.com --name "Admin"`.
6. Start the application: `pnpm dev`.

Public self-registration is disabled. Users are provisioned by an administrator.

## Verification

```text
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

## Architectural documentation

- Product requirements: `PRD_Ads_Tracker_V1.md`
- Locked product decisions: `docs/DECISIONS.md`
- Module boundaries: `docs/ARCHITECTURE.md`
