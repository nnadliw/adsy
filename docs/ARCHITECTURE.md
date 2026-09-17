# Architecture

Ads Tracker is a modular monolith. Deployment is one Next.js application and one PostgreSQL database, while code ownership is split by business capability.

## Dependency direction

```text
app routes / UI
       ↓
application services
       ↓
domain policies and ports
       ↓
repositories / database / external adapters
```

- UI components do not calculate reconciliation metrics.
- Route handlers and server actions authenticate, authorize, validate input, and call application services.
- Application services own use-case transactions.
- Domain code is independent of Next.js and UI code.
- Infrastructure implements domain/application ports.

## Modules

- `auth`: identity, sessions, ADMIN/OPERATOR authorization.
- `master-data`: Ad Accounts, Landing Pages, and Meta Campaigns (Phase 2).
- `imports`: workbook staging, validation, and idempotent commit (Phase 3).
- `attribution`: exact mapping policies and attribution history (Phase 2–4).
- `transactions`: current transaction state and append-only versions (Phase 3).
- `snapshots`: immutable Meta snapshots and frozen website references (Phase 5).
- `metrics`: canonical calculations shared by all consumers (Phase 5).
- `reporting`: Dashboard, Himpunan All, daily detail, and drill-down (Phase 6).
- `audit`: append-only security and business action metadata.

## Data invariants

- Money is exact and never stored as binary floating point.
- Missing data is represented independently from numeric zero.
- Current reports may change after a transaction update; historical snapshots may not.
- Any website aggregate must retain a route to the transaction versions that formed it.
- Import confirmation and snapshot capture are transactional operations.

## Security boundary

The protected application layout performs a full server-side session lookup. Every future state-changing server action and route handler must independently call the authorization helpers; hiding a control in the UI is not authorization.
