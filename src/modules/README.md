# Application modules

Only the authentication implementation and cross-cutting foundations are active in Phase 1. The remaining business modules are deliberately deferred:

- `master-data` — Phase 2
- `imports` — Phase 3 (only the storage port exists now)
- `attribution` — Phase 2–4
- `transactions` — Phase 3
- `snapshots` and `metrics` — Phase 5
- `reporting` — Phase 6

Each module will expose application use cases and ports. Next.js routes may depend on those public contracts; modules must not depend on route/UI components.
