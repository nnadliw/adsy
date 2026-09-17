# Ads Tracker V1 Decision Log

This document records approved product decisions that refine the PRD. The PRD remains the primary source of truth; when a listed ambiguity is resolved here, this decision is normative for V1.

## ADR-001 — Application architecture

- Status: Accepted
- Decision: Build a TypeScript modular monolith using Next.js, PostgreSQL, and Drizzle ORM.
- Boundary: UI and transport layers may orchestrate requests but may not own business calculations. Domain/application services remain authoritative.
- Constraint: Phase 1 establishes module boundaries only. Phase 2+ domain workflows are not implemented during Phase 1.

## ADR-002 — Canonical website revenue

- Status: Accepted
- Decision: The source `Total` field is the canonical website transaction value for V1.
- Isolation: Source-field selection belongs to an import mapping/parser policy and must not be repeated across reports or formulas.
- Change strategy: A future source validation may replace this policy without changing downstream metric contracts.

## ADR-003 — Transaction identity

- Status: Accepted
- Decision: `Invoice ID` is globally unique in V1.
- Isolation: Uniqueness is enforced in the transaction persistence/domain identity boundary. Other services must not embed global-uniqueness assumptions.
- Change strategy: The identity policy can later become a composite key if real collisions are found.

## ADR-004 — Business date and current-state reporting

- Status: Accepted
- Decision: Reporting date comes from the source transaction date interpreted with `Asia/Jakarta`, never from upload date.
- Decision: A later Waiting → Success update changes the current daily report and Himpunan All row for the original transaction business date.
- Consequence: Current reports are intentionally revisable as transaction state changes.

## ADR-005 — Snapshot time semantics

- Status: Accepted
- Website metrics are cumulative for the selected business date using data available when the snapshot is saved.
- Meta Leads, Spend, and Meta Conversion Value are cumulative daily values through snapshot time.
- Snapshot website counters and transaction-version references are frozen and never recomputed from current transactions.
- Dashboard Meta-vs-Web values use the latest VALID snapshot's frozen state.
- Snapshot timestamps are server generated; reporting boundaries use `Asia/Jakarta`.

## ADR-006 — Missing website data

- Status: Accepted
- A snapshot may be saved while expected website data is missing only after explicit warning and confirmation.
- Missing data is represented as `NOT_IMPORTED` and `null`; it must never be coerced to zero.
- A confirmed import containing zero relevant transactions is `IMPORTED` with numeric zero.
- Himpunan All is one aggregate row per business date across all monitored Ad Accounts and Landing Pages. It is `INCOMPLETE` when any expected Landing Page has no import for that date.

## ADR-007 — Snapshot lifecycle

- Status: Accepted
- Snapshots are immutable and have lifecycle `VALID` or `VOID`.
- Corrections create a replacement snapshot. A voided snapshot remains auditable and is excluded from latest-valid-snapshot selection.
- Replacement/void operations require actor, timestamp, reason, and an explicit relationship between snapshots.

## ADR-008 — Historical traceability

- Status: Accepted
- Transaction changes create append-only transaction versions.
- A snapshot retains references to the exact transaction versions used for its website values.
- The stored counters and referenced transaction versions must be committed atomically and remain reproducible.

## ADR-009 — Attribution and UTM normalization

- Status: Accepted
- Preserve all raw UTM values exactly as imported.
- Do not assign Meta object semantics to `utm_id`, `utm_term`, or `utm_content` without external verification.
- Reusable exact mappings use an explicitly configured set of UTM fields/signature.
- Matching normalization may trim surrounding whitespace and converts an empty normalized string to `null`.
- Case-insensitive comparison is allowed only for an explicit `utm_campaign` campaign-name rule.
- Do not perform fuzzy matching, aggressive normalization, or implicit URL decoding.
- An unknown signature remains Unattributed.
- Reusable attribution mapping management is ADMIN-only in V1.

## ADR-010 — Numeric validation and precision

- Status: Accepted
- Meta Leads is an integer greater than or equal to zero.
- Spend and Meta Conversion Value are exact, non-negative currency values.
- Whole Rupiah is stored as `BIGINT`; no currency value uses binary floating point.
- Division by zero returns `null` and is rendered as `—`.

## ADR-011 — Roles and authorization

- Status: Accepted
- V1 roles are `ADMIN` and `OPERATOR`.
- ADMIN can manage users, master data, and reusable mappings, and can perform operational workflows.
- OPERATOR can import website data, create snapshots, and view dashboards/reports.
- Authorization is enforced in server application boundaries, never only in navigation/UI.

## ADR-012 — Source workbook storage

- Status: Accepted for Phase 1 boundary
- Phase 1 defines source-workbook storage metadata and a storage port.
- Original workbook persistence and object-storage implementation are deferred to Phase 3 and do not block Phase 1.

## Deferred verification items

The following still require source fixtures or operational confirmation before their owning phase:

- Actual workbook headers, row placement, value formats, and file-size/row-volume limits.
- Full production payment-status universe and safe aliases.
- Exact configurable UTM signature definitions and collision rules.
- Expected Landing Page membership as-of each business date.
- Object-storage provider and retention policy.
- Exact infrastructure/deployment target.
