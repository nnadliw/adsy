# PRD --- Ads Tracker V1

**Document type:** Product Requirements Document\
**Product:** Internal Ads Tracking & Reconciliation System\
**Version:** 1.1\
**Status:** Implementation-aligned / Phase 7 in progress\
**Implementation baseline:** 591112d\
**Last aligned checkpoint:** Phase 7.1 — Authoritative Import Coverage\
**Primary users:** Marketing / Ads Operations Team\
**Reference workflow:** `Analisa Pixel` + `Himpunan All` Excel workflow\
**Scope:** V1 / MVP

> Note: Version 1.1 aligns the original product requirements with frozen implementation decisions made through Phase 7.1.

------------------------------------------------------------------------

## 1. Product Overview

Ads Tracker V1 is an internal web application that replaces the daily
spreadsheet workflow currently used to reconcile Meta Ads performance
with actual website/landing-page transactions.

The application must:

1.  Import transaction data exported from each landing-page campaign.
2.  Attribute website transactions to Meta campaigns using UTM data.
3.  Allow operators to manually enter the small subset of Meta Ads data
    required for each snapshot.
4.  Automatically calculate Web Leads, tracking gaps, revenue metrics,
    and ROAS.
5.  Preserve multiple snapshots throughout the day.
6.  Automatically generate the daily equivalent of the existing
    `Himpunan All` report.
7.  Make every aggregated website number auditable down to its
    underlying transactions.
8.  Clearly distinguish zero data from data that has not yet been
    imported.

V1 intentionally does **not** integrate directly with the Meta Ads API.
Meta Ads metrics are manually entered. API automation can be added later
without changing the core data model.

------------------------------------------------------------------------

## 2. Problem Statement

The current workflow relies heavily on Excel.

Operators repeatedly:

-   download transaction exports from landing pages;
-   inspect Success and Waiting transactions;
-   count website leads;
-   manually compare website data with Meta Ads;
-   input Meta Leads, Web Leads, Spend, and Conversion Value into
    `Analisa Pixel`;
-   calculate gaps and ROAS;
-   repeat the process multiple times per day;
-   manually maintain a separate daily aggregate in `Himpunan All`.

This causes:

-   repetitive data entry;
-   duplicate calculations;
-   increased risk of human error;
-   limited auditability;
-   horizontal spreadsheet growth for every snapshot;
-   difficulty tracking historical changes during the day;
-   difficulty investigating unattributed transactions;
-   no single operational dashboard.

The web application must make **website-derived metrics automatic**
while keeping Meta input fast.

------------------------------------------------------------------------

## 3. Product Goals

### 3.1 Primary Goals

-   Reduce manual input required for daily tracking.
-   Automatically derive website metrics from imported transaction
    files.
-   Reconcile Meta Ads leads against website leads.
-   Preserve intraday snapshot history.
-   Automatically generate daily aggregate metrics.
-   Provide reliable UTM-based attribution.
-   Provide drill-down from aggregate metrics to transactions.
-   Make the workflow faster than the current Excel workflow.

### 3.2 Success Criteria

V1 is successful when an operator can perform the daily workflow as:

``` text
Download landing-page exports
        ↓
Upload files to Ads Tracker
        ↓
Review attribution
        ↓
Open Analisa Pixel
        ↓
Enter Meta Leads + Spend + Meta Conversion Value
        ↓
Save Snapshot
        ↓
Dashboard + Himpunan All update automatically
```

The operator must never need to manually calculate ROAS, Success/Waiting
totals, Web Leads, or tracking gaps.

------------------------------------------------------------------------

## 4. Non-Goals --- V1

The following are explicitly outside V1:

-   Meta Ads API integration.
-   Automatic pulling of Meta campaigns.
-   Automatic pulling of Meta spend.
-   Automatic pulling of Meta conversion values.
-   Bank/account balance (`Saldo`) workflow.
-   AI recommendations.
-   Campaign optimization recommendations.
-   Automated budget changes.
-   WhatsApp notifications.
-   Email notifications.
-   Advanced predictive analytics.
-   Multi-company SaaS architecture.
-   Mobile-native application.

Architecture should not unnecessarily prevent these features from being
added later.

------------------------------------------------------------------------

## 5. Core Domain Model

The system must distinguish the following entities.

### 5.1 Ad Account

A Meta advertising account.

Examples:

-   Adspro 1451
-   Adspro 1452
-   Adsumo HKM 16

One Ad Account can contain many Meta Campaigns.

------------------------------------------------------------------------

### 5.2 Meta Campaign

An advertising campaign being monitored.

Examples:

-   `SUDAN - ANAK GENDONG NANGIS`
-   `SUDAN - UST. KHALID`
-   `SUDAN - tendang`

A Meta Campaign belongs to:

-   one Ad Account;
-   one Landing Page Campaign.

Multiple Meta Campaigns may point to the same Landing Page Campaign.

------------------------------------------------------------------------

### 5.3 Landing Page Campaign

The website fundraising/landing-page destination.

Example:

`SAATNYA KITA PEDULI SUDAN`

A Landing Page Campaign may receive traffic from multiple Meta
Campaigns.

Relationship:

``` text
Landing Page Campaign
        ↑
        │ many-to-one
        │
Meta Campaign
        ↑
        │
Ad Account
```

Example:

``` text
SAATNYA KITA PEDULI SUDAN
│
├── Adspro 1451
│   └── SUDAN - ANAK GENDONG NANGIS
│
├── Adspro 1452
│   └── SUDAN - UST. KHALID
│
└── Adsumo HKM 16
    └── SUDAN - tendang
```

------------------------------------------------------------------------

### 5.4 Website Transaction

An individual transaction exported from the landing-page platform.

Transactions are the ground truth for website-side:

-   leads;
-   Success/Waiting counts;
-   actual revenue;
-   UTM attribution.

The original raw UTM fields must always be retained.

------------------------------------------------------------------------

### 5.5 Meta Snapshot

A point-in-time capture of Meta Ads metrics.

There may be multiple snapshots on the same day.

Example:

``` text
08:12
10:24
13:11
16:03
```

Snapshots are immutable historical records by default.

**Actual V1 contract:**
Snapshot = immutable Meta-side operational capture.

Snapshot authority:
- latest VALID snapshot
- ordered by capturedAt DESC, id DESC

Snapshot states:
- VALID
- VOID

Corrections:
- replacement snapshot rather than in-place historical mutation

New snapshot creation requires authoritative website coverage for:
Landing Page × Business Date

If coverage exists with zero transactions:
- website data = AVAILABLE
- Web Leads = 0
- snapshot creation allowed

If coverage does not exist:
- website data = UNKNOWN / NOT IMPORTED
- Web Leads = missing
- snapshot creation blocked

Frozen campaign-level snapshot website metric: `websiteLeads` plus transaction/version membership provenance. Current reporting remains based on current Phase 3 website transaction truth.

------------------------------------------------------------------------

## 6. Source Website File

V1 must support `.xlsx` landing-page transaction exports matching the
observed source structure.

Expected fields include:

-   Invoice ID
-   Date / Transaction Date
-   Program / Campaign
-   Nominal
-   Total
-   Payment Status
-   Payment Method
-   UTM Source
-   UTM Medium
-   UTM Content
-   UTM Campaign
-   UTM Term
-   UTM ID

Column parsing should tolerate minor capitalization/spacing differences
when safe.

The import process must validate required columns before committing
data.

------------------------------------------------------------------------

## 7. Website Transaction Status

At minimum V1 supports:

-   `Success`
-   `Waiting`

Unknown statuses must not be silently converted.

If another status is encountered:

1.  preserve its original value;
2.  show it in import validation;
3.  exclude it from Success/Waiting formulas unless explicitly
    supported.

------------------------------------------------------------------------

## 8. Transaction Identity and Upsert

`Invoice ID` is the unique business identifier for a transaction.

Database constraint:

``` text
invoice_id UNIQUE
```

Re-importing the same transaction must **not create duplicates**.

Example:

``` text
10:00
INV-ABC → Waiting

14:00
INV-ABC → Success
```

The second import updates the existing transaction.

Important fields that may change must be updated, including Payment
Status and relevant monetary fields.

The application should maintain `created_at` and `updated_at`.

Optional import audit metadata should record which import last updated a
transaction.

------------------------------------------------------------------------

## 9. UTM Attribution

### 9.1 Purpose

Website transactions should be automatically mapped to the Meta Campaign
that generated them whenever sufficient UTM information exists.

**Attribution identity:**
Landing Page + exact configurable subset of raw UTM signature.

Observed source fields:

``` text
utm_source
utm_medium
utm_content
utm_campaign
utm_term
utm_id
```

### 9.2 Important Constraint

Do **not** assume semantic meaning such as:

``` text
utm_id = Meta Campaign ID
utm_term = Meta Ad Set ID
```

until externally verified.

V1 treats these as stable attribution identifiers, not as guaranteed
Meta object IDs.

### 9.3 Attribution Priority

**Rules:**
- exact only
- no fuzzy matching
- raw UTM always preserved
- unknown → Unattributed
- reusable mappings ADMIN-managed

Mapping/re-evaluation remains logically separate from transaction import confirmation. Himpunan core reconciliation must not depend on successful attribution.

### 9.4 Raw Data Preservation

Never overwrite raw UTM values when mapping a transaction.

Store:

``` text
raw UTM fields
+
resolved meta_campaign_id
```

separately.

### 9.5 Unattributed Transaction

A transaction is Unattributed when no Meta Campaign can be safely
resolved.

Example causes:

-   UTM fields empty;
-   UTM identifier not yet registered;
-   campaign mapping does not exist.

Unattributed is not an error state. It is a valid attribution state
requiring review.

------------------------------------------------------------------------

## 10. Manual Attribution

Users must be able to open an unattributed transaction and map it to a
Meta Campaign.

Display:

-   Invoice ID
-   Landing Page
-   Payment Status
-   Total
-   UTM Source
-   UTM Medium
-   UTM Content
-   UTM Campaign
-   UTM Term
-   UTM ID

Action:

``` text
Map to Meta Campaign
[ campaign selector ]

☑ Apply mapping to transactions with the same UTM signature

[ Save Mapping ]
```

After saving a reusable mapping, the system should re-evaluate matching
existing unattributed transactions.

Manual mapping must never alter the transaction's raw UTM data.

------------------------------------------------------------------------

## 11. Website Metrics

For a selected period/campaign:

### Web Leads

``` text
Web Leads = COUNT(relevant website transactions)
```

Unless otherwise configured, both Success and Waiting are leads.

### Success Leads

``` text
COUNT(payment_status = Success)
```

### Waiting Leads

``` text
COUNT(payment_status = Waiting)
```

### Website Acquisition

``` text
Success Leads + Waiting Leads
```

### Success Revenue

Use the same monetary field represented by the existing operational
export/Excel logic.

``` text
SUM(transaction value WHERE status = Success)
```

### Waiting Revenue

``` text
SUM(transaction value WHERE status = Waiting)
```

### Website Revenue / All Real Revenue

``` text
Success Revenue + Waiting Revenue
```

The implementation must use one canonical transaction-value field after
confirming the export schema (`Total` vs another source amount). Do not
mix monetary fields.

------------------------------------------------------------------------

## 12. Meta Snapshot Input

For each active Meta Campaign, V1 requires only three manually entered
metrics:

1.  Meta Leads
2.  Spend
3.  Meta Conversion Value

The system calculates all derived values.

Snapshot UI must be optimized for keyboard input.

Users should be able to move quickly between fields using Tab.

------------------------------------------------------------------------

## 13. Snapshot Rules

A snapshot contains:

``` text
snapshot_date
snapshot_time
created_at
created_by
```

and one item per monitored Meta Campaign:

``` text
meta_campaign_id
meta_leads
spend
conversion_value
```

Website metrics do not need to be manually stored as editable values.

However, for historical accuracy the implementation must ensure
historical snapshot views can reconstruct the website state applicable
at snapshot time.

Frozen V1 implementation contract:

Store the campaign-level website leads counter on each snapshot item at save time:

``` text
websiteLeads
```

along with transaction and version membership provenance (`pixel_snapshot_memberships` recording `website_transaction_id` and `transaction_version_id`).

V1 does not freeze `success_leads`, `waiting_leads`, `success_revenue`, or `waiting_revenue` on snapshot items.

This preserves the operator's view of campaign Web Leads at snapshot time while recording exact transaction version membership.

Raw transactions remain the source of truth for current-state reporting.

------------------------------------------------------------------------

## 14. Analisa Pixel Formulas

Per Meta Campaign:

### Lead Gap

``` text
Lead Gap = Meta Leads - Web Leads
```

Positive value:

Meta reports more leads than the website.

Negative value:

Website reports more leads than Meta.

### Web Capture Rate

``` text
Web Capture Rate = Web Leads / Meta Leads
```

### Tracking Gap %

To retain the existing reconciliation concept:

``` text
Tracking Gap % =
(Meta Leads - Web Leads) / Meta Leads
```

If Meta Leads = 0, return `null`, displayed as `—`.

### Meta ROAS

``` text
Meta ROAS =
Meta Conversion Value / Spend
```

If Spend = 0:

``` text
ROAS = null
```

UI displays:

`—`

Do not display division errors.

------------------------------------------------------------------------

## 15. Snapshot Aggregate

For a snapshot:

``` text
Total Meta Leads =
SUM(meta_leads)

Total Web Leads =
SUM(websiteLeads)

Total Gap =
Total Meta Leads - Total Web Leads

Total Spend =
SUM(spend)

Total Meta Conversion Value =
SUM(conversion_value)

Aggregate Meta ROAS =
Total Meta Conversion Value / Total Spend
```

Do not average campaign ROAS values.

------------------------------------------------------------------------

## 16. Landing Page Reconciliation

For each Landing Page Campaign:

``` text
Actual Landing Page Leads =
COUNT(all Success + Waiting transactions)

Attributed Leads =
COUNT(transactions with resolved meta_campaign_id)

Unattributed Leads =
Actual Landing Page Leads - Attributed Leads
```

This must be shown independently from Meta-vs-Web tracking gap.

These are two different concepts:

### Meta Tracking Gap

``` text
Meta Leads vs attributed Website Leads
```

### Attribution Coverage

``` text
Attributed Website Transactions vs Actual Landing Page Transactions
```

Do not combine them.

------------------------------------------------------------------------

## 17. Attribution Coverage

Optional but recommended V1 metric:

``` text
Attribution Coverage =
Attributed Website Leads / Actual Landing Page Leads
```

Example:

``` text
70 attributed / 71 actual
= 98.59%
```

If actual leads = 0, display `—`.

------------------------------------------------------------------------

## 18. Himpunan All --- Daily Report

`Himpunan All` becomes a generated report rather than a manual input
table.

One row represents one **Landing Page × Business Date**.

Row universe:
- authoritative CONFIRMED coverage evidence
- UNION current website transaction evidence
- UNION VALID Pixel snapshot evidence

Repeated evidence must produce one logical LP/date row.

Website authority:
- current Phase 3 canonical website_transactions

Meta authority:
- latest VALID snapshot for the same LP/date
- ORDER BY capturedAt DESC, id DESC

Himpunan must NOT use frozen campaign snapshot `websiteLeads` as the source for current daily website totals.

Daily Meta metrics use the **latest valid snapshot of that day**.

Daily website metrics use the relevant transaction state for that
reporting day.

Required columns:

``` text
Date
Success Revenue
Waiting Revenue
Website Revenue
Meta Conversion Value
Conversion Value Gap
Success Revenue Rate
Success Leads
Waiting Leads
Website Acquisition
Meta Leads
Acquisition Gap
Success Acquisition Rate
Spend
Spend Rate
Meta ROAS
Website ROAS
Success ROAS
```

------------------------------------------------------------------------


## 19. Himpunan All Formulas

**Authoritative website zero:**
- Success Revenue = 0
- Waiting Revenue = 0
- Website Revenue = 0
- Success Leads = 0
- Waiting Leads = 0
- Website Acquisition = 0

Division denominator = 0 → `null` / `—`
Therefore:
- Success Revenue Rate = 0/0 → null
- Success Acquisition Rate = 0/0 → null
- Spend Rate = Spend/0 → null

But with Spend > 0, then:
- Website ROAS = 0 / Spend = 0
- Success ROAS = 0 / Spend = 0

With Meta available:
- Acquisition Gap = Meta Leads - Website Acquisition
- Conversion Value Gap = Meta Conversion Value - Website Revenue
So authoritative website zero produces the full Meta value as the gap.

If website authority is missing:
- website-dependent gap/rate metrics = null

### Website Revenue

``` text
Website Revenue =
Success Revenue + Waiting Revenue
```

### Conversion Value Gap

``` text
Conversion Value Gap =
Meta Conversion Value - Website Revenue
```

### Success Revenue Rate

Existing Excel behavior:

``` text
Success Revenue Rate =
Success Revenue / Website Revenue
```

Note: although previously labelled similarly to a conversion rate, this
represents the share of revenue in Success status.

UI may retain familiar terminology while providing a tooltip explaining
the formula.

### Website Acquisition

``` text
Website Acquisition =
Success Leads + Waiting Leads
```

### Acquisition Gap

``` text
Acquisition Gap =
Meta Leads - Website Acquisition
```

### Success Acquisition Rate

``` text
Success Acquisition Rate =
Success Leads / Website Acquisition
```

### Spend Rate

Existing Excel behavior:

``` text
Spend Rate =
Spend / Website Revenue
```

Use the exact existing operational formula unless product owner later
requests a naming/formula change.

### Meta ROAS

``` text
Meta ROAS =
Meta Conversion Value / Spend
```

### Website ROAS / All Real ROAS

``` text
Website ROAS =
Website Revenue / Spend
```

### Success ROAS

``` text
Success ROAS =
Success Revenue / Spend
```

For all division formulas:

``` text
denominator = 0 → null
```

UI:

``` text
—
```

Never show `Infinity`, `NaN`, or `#DIV/0!`.

------------------------------------------------------------------------

## 20. Dashboard

### Purpose

Answer:

> How are ads performing today and is tracking healthy?

### Date Controls

Default:

``` text
Today
```

Allow selecting another date.

Future enhancement may add date ranges.

### Overview Cards

Required:

-   Meta Leads
-   Web Leads
-   Tracking Gap
-   Ad Spend
-   Meta Conversion Value
-   Website Revenue

### ROAS Cards

Required:

-   Meta ROAS
-   Website ROAS
-   Success ROAS

### Campaign Performance Table

Columns:

``` text
Ad Account
Campaign
Meta Leads
Web Leads
Gap
Spend
Meta Conversion Value
Meta ROAS
Status
```

Use the latest snapshot for the selected date.

Campaign row click opens campaign/snapshot detail.

------------------------------------------------------------------------

## 21. Dashboard Drill-Down

Aggregated website metrics must be auditable.

Examples:

Click:

``` text
Web Leads: 71
```

→ show relevant transactions.

Click:

``` text
Success Revenue: Rp4.755.623
```

→ show Success transactions forming that value.

Click:

``` text
Unattributed: 1
```

→ open Unattributed Data filtered to those transactions.

The user must be able to answer:

> "Where did this number come from?"

without reopening Excel.

------------------------------------------------------------------------

## 22. Analisa Pixel Page

### Header

Display:

-   selected date;
-   latest snapshot time;
-   `Buat Snapshot` action.

### Website Import Status

Before snapshot entry, display Landing Page data freshness.

Example:

``` text
Peduli Sudan
✓ Last import 13:31

Harapan Palestina
✓ Last import 13:28

Sedekah Subuh
⚠ Belum upload
```

**Missing data and zero leads must be visually distinct.**

Do not convert "not imported" to `0`.

### Snapshot Input Table

Columns:

``` text
No
Ad Account
Campaign
Meta Leads [input]
Web Leads [automatic]
Gap [automatic]
Spend [input]
Meta Conversion Value [input]
Meta ROAS [automatic]
```

### Save Snapshot

Before saving:

-   validate numeric fields;
-   validate non-negative values where appropriate;
-   allow zero;
-   clearly identify missing required input.

On success show aggregate summary.

------------------------------------------------------------------------

## 23. Snapshot History

Tab:

``` text
Input Snapshot | History Snapshot
```

History table:

``` text
Time
Meta Leads
Web Leads
Gap
Gap %
Spend
Meta Conversion Value
Meta ROAS
```

Clicking a snapshot opens its campaign-level detail.

Snapshots must not be represented as repeated horizontal spreadsheet
blocks.

History is chronological/vertical.

------------------------------------------------------------------------


## 24. Import Website Page

### Step 1 --- Upload

Inputs:

``` text
Tanggal Data / Date
Landing Page Campaign
Excel File
```

Accepted format V1:

`.xlsx`

**Tanggal Data / Date** is `coverageBusinessDate`. It represents the logical Landing Page business date covered by the import. It is NOT source export timestamp, transaction timestamp, file modification timestamp, importedAt / createdAt timestamp, or inferred date.
Coverage date is persisted while the batch is pending. Confirmation changes batch state but must not allow the client to silently rewrite its persisted coverage date.
A structurally valid zero-transaction workbook may still be confirmed and establish authoritative zero coverage. Do not infer legacy coverage retroactively.

### Step 2 --- Preview

Do not immediately commit uploaded data.

Show:

``` text
File name
Total Transactions
Success
Waiting
Success Revenue
Waiting Revenue
```

Attribution breakdown:

``` text
Campaign
Leads
Success
Waiting
Revenue
Mapping Status
```

Also display:

``` text
Unattributed
Unknown Status
Validation Errors
```

### Step 3 --- Confirm Import

Actions:

``` text
Cancel
Import N Data
```

### Import Result

Show:

``` text
Rows processed
New transactions
Updated transactions
Unchanged transactions
Unattributed transactions
Rejected rows
```

If validation makes the file unsafe to import, block commit and show
errors.

------------------------------------------------------------------------

## 25. Unattributed Data Page

Filters:

-   Date
-   Landing Page
-   UTM Campaign
-   Status

Table:

``` text
Invoice
Landing Page
UTM Campaign
UTM ID
Payment Status
Total
Action
```

Transaction detail should expose all UTM fields.

Mapping action should allow selecting an existing Meta Campaign.

------------------------------------------------------------------------

## 26. Master Data --- Ad Accounts

CRUD requirements:

``` text
Create
Read
Update
Deactivate
```

Fields:

``` text
id
name
status
created_at
updated_at
```

Avoid hard deletion if referenced by historical data.

------------------------------------------------------------------------

## 27. Master Data --- Landing Pages

Fields:

``` text
id
name
status
created_at
updated_at
```

Optional future-ready fields:

``` text
external_identifier
slug
```

Do not require them in V1.

------------------------------------------------------------------------

## 28. Master Data --- Meta Campaigns

Fields:

``` text
id
ad_account_id
landing_page_id
name
status
created_at
updated_at
```

Attribution mapping should be stored separately rather than overloading
the campaign record.

This allows multiple UTM signatures to resolve to one campaign.

------------------------------------------------------------------------

## 29. Conceptual Database Schema

> Note: This section is conceptual / original recommended schema. Repository migrations/schema are authoritative for physical implementation details.

Implementation-aligned V1 invariants include:
- import batches have lifecycle state
- import batches may carry `coverageBusinessDate`
- transactions have immutable version history
- attribution history is append-only
- current transaction attribution pointers represent current state
- snapshots have VALID/VOID lifecycle
- replacement snapshots preserve history
- snapshot website membership/provenance is retained

Exact SQL may vary by chosen stack.

### users

``` text
id
name
email
password_hash / auth_provider_id
role
status
created_at
updated_at
```

### ad_accounts

``` text
id
name
status
created_at
updated_at
```

### landing_pages

``` text
id
name
status
created_at
updated_at
```

### meta_campaigns

``` text
id
ad_account_id FK
landing_page_id FK
name
status
created_at
updated_at
```

### attribution_mappings

``` text
id
meta_campaign_id FK
utm_campaign nullable
utm_term nullable
utm_id nullable
utm_content nullable
signature_hash nullable
is_active
created_at
updated_at
```

Add an appropriate uniqueness rule to prevent conflicting active
mappings.

### website_transactions

``` text
id
invoice_id UNIQUE
landing_page_id FK
meta_campaign_id FK nullable
transaction_date
payment_status
amount nullable
total
payment_method nullable
utm_source nullable
utm_medium nullable
utm_content nullable
utm_campaign nullable
utm_term nullable
utm_id nullable
source_import_id FK nullable
created_at
updated_at
```

### website_imports

``` text
id
landing_page_id FK
report_date
file_name
file_hash nullable
total_rows
new_rows
updated_rows
unchanged_rows
unattributed_rows
rejected_rows
imported_by FK
imported_at
```

### meta_snapshots

``` text
id
snapshot_date
snapshot_time
created_by FK
created_at
```

### meta_snapshot_items

``` text
id
snapshot_id FK
meta_campaign_id FK
meta_leads
spend
conversion_value
website_leads
created_at
```

(Accompanied by `pixel_snapshot_memberships` linking `website_transaction_id` and `transaction_version_id` for provenance).

Recommended unique constraint:

``` text
(snapshot_id, meta_campaign_id)
```

------------------------------------------------------------------------

## 30. Monetary Data

Do not use floating-point types for currency.

Use:

-   integer Rupiah; or
-   fixed precision decimal.

Recommended for IDR:

``` text
BIGINT
```

when values are stored as whole Rupiah.

Example:

``` text
Rp 4.755.623
→ 4755623
```

ROAS/rates should use decimal arithmetic.

------------------------------------------------------------------------

## 31. Date and Time

Business timezone:

``` text
Asia/Jakarta
```

Store timestamps safely (prefer UTC internally) and render operational
dates/times in Asia/Jakarta.

A report day follows Jakarta calendar boundaries.

Snapshot timestamp must be generated by the server.

------------------------------------------------------------------------

## 32. Formatting

### Currency

Indonesian Rupiah:

``` text
Rp4.755.623
Rp671.334
```

### Percentages

Examples:

``` text
26,1%
41,18%
```

### ROAS

Default two decimal places:

``` text
2,92
1,57
```

Do not modify stored precision merely for display.

------------------------------------------------------------------------

## 33. Navigation

Desktop sidebar:

``` text
Dashboard

TRACKING
  Analisa Pixel
  Import Website
  Unattributed Data

REPORT
  Himpunan All

MASTER DATA
  Ad Accounts
  Meta Campaigns
  Landing Pages

Settings
```

Badge Unattributed Data when unresolved transactions exist.

------------------------------------------------------------------------

## 34. Roles and Permissions

V1 can begin with two roles.

### Admin

Can:

-   manage users;
-   manage master data;
-   create/edit mappings;
-   import website files;
-   create snapshots;
-   view all reports.

### Operator

Can:

-   import website files;
-   create snapshots;
-   view dashboards/reports;
-   review unattributed data and view existing mappings.

Reusable attribution mapping mutations remain ADMIN-only.
Authorization is server-side.

------------------------------------------------------------------------

## 35. UI/UX Requirements

Design direction:

-   desktop-first;
-   light main workspace;
-   dark/navy sidebar;
-   blue primary action color;
-   compact operational tables;
-   high information density without spreadsheet clutter;
-   clear green/success, amber/warning, red/problem states;
-   keyboard-friendly Meta entry.

Do not depend only on color to communicate status.

Use labels/icons/text as well.

------------------------------------------------------------------------


------------------------------------------------------------------------

## 36. Data Freshness and Authoritative Import Coverage

Website campaign status must support:

``` text
AVAILABLE / IMPORTED
UNKNOWN / NOT_IMPORTED
STALE (optional)
```

Example:

``` text
✓ Peduli Sudan — Sudah diimpor

⚠ Sedekah Subuh — Belum diimpor
```

**Authoritative source:** confirmed coverage assertion.

STALE remains optional/future unless already implemented.
Current Phase 7.1 UI does not require a precise “last import timestamp”. Do not claim one exists if implementation only displays "Sudah diimpor" / "Belum diimpor".

### 36.1 Authoritative Import Coverage

**Coverage Grain** = Landing Page × Business Date
Business timezone: `Asia/Jakarta`

Authoritative coverage exists iff:
- matching import batch
- AND status = `CONFIRMED`
- AND coverageBusinessDate matches requested business date

Explicitly state:
- `PENDING_REVIEW` does not establish coverage.
- `ABORTED` does not establish coverage.
- Legacy `CONFIRMED` imports with NULL `coverageBusinessDate` do not establish explicit coverage.
- Multiple confirmed imports for the same LP/date still represent one logical coverage assertion.

### 36.2 Zero vs Missing Contract

This distinction is mandatory. The four states:

1. **Coverage + no transactions** → authoritative website zero
2. **Coverage + transactions** → current transaction truth
3. **No coverage + transactions** → current transaction truth
4. **No coverage + no transactions** → website data missing

Legacy compatibility rule: Actual transaction evidence remains reportable current truth even when explicit coverage metadata does not exist.
Transaction existence does NOT establish coverage. Transaction existence cannot be used to infer an authoritative zero.

Therefore: **zero ≠ missing**

UI representation:
- authoritative numeric zero → `0` / `Rp0`
- missing → `—`

------------------------------------------------------------------------

## 37. Campaign Active State

Inactive campaigns:

-   remain visible in historical reports;
-   should not appear in new snapshot input by default;
-   must never be deleted if historical data references them.

Landing Pages and Ad Accounts follow the same historical-preservation
principle.

------------------------------------------------------------------------

## 38. Validation Rules

### Meta Inputs

`meta_leads`

-   integer;

-   = 0.

`spend`

-   numeric/currency;

-   = 0.

`conversion_value`

-   numeric/currency;

-   = 0.

### File Import

Reject/block import when:

-   workbook cannot be parsed;
-   required transaction identifier missing for all rows;
-   required transaction structure cannot be identified;
-   selected Landing Page clearly conflicts with file metadata where
    validation is possible.

Warn, but do not necessarily block, when:

-   some UTM values are missing;
-   unknown payment statuses occur;
-   transactions are unattributed.

------------------------------------------------------------------------

## 39. Import Idempotency

Uploading the same export multiple times must be safe.

The application should:

1.  parse file;
2.  normalize Invoice ID;
3.  find existing transaction;
4.  compare fields;
5.  insert/update/no-op;
6.  report result.

Optional:

Store file hash to detect exact duplicate uploads, but transaction-level
upsert remains mandatory because later exports can contain updated
statuses.

------------------------------------------------------------------------

## 40. Auditability

Important actions should be auditable:

-   file imported;
-   snapshot created;
-   campaign mapping created/changed;
-   transaction attribution manually changed.

Minimum audit metadata:

``` text
user
timestamp
action
entity
entity_id
```

Full audit-log UI is optional V1, but data architecture should support
it.

------------------------------------------------------------------------

## 41. Error Handling

Never expose raw stack traces to users.

Provide actionable messages.

Examples:

``` text
File tidak dapat dibaca. Pastikan file berformat .xlsx.
```

``` text
Kolom Invoice ID tidak ditemukan.
```

``` text
3 transaksi memiliki UTM yang belum dikenali. Data tetap dapat diimport.
```

``` text
Snapshot gagal disimpan. Periksa field yang ditandai.
```

------------------------------------------------------------------------

## 42. Empty States

Examples:

### No snapshot

``` text
Belum ada snapshot untuk 17 September 2026.
Buat snapshot pertama.
```

### No website import

``` text
Data website belum diupload untuk landing page ini.
```

### No unattributed transactions

``` text
Semua transaksi berhasil teratribusi.
```

------------------------------------------------------------------------

## 43. Performance Expectations

V1 is an internal application, but common interactions should feel
immediate.

Targets:

-   standard page response: \< 2 seconds under normal internal usage;
-   common filters: \< 1 second where practical;
-   Excel import: provide progress/loading state;
-   avoid N+1 database queries on campaign/transaction tables;
-   paginate large transaction lists.

Do not load every historical transaction into the browser.

------------------------------------------------------------------------

## 44. Security Requirements

-   Authentication required for all application pages.
-   Passwords must never be stored in plaintext.
-   Validate file type and workbook parsing.
-   Sanitize user-controlled strings.
-   Parameterize database queries / use safe ORM.
-   Protect state-changing requests against appropriate web threats.
-   Enforce authorization server-side.
-   Set reasonable upload size limits.
-   Do not execute macros from uploaded workbooks.
-   Treat Excel content as untrusted input.

------------------------------------------------------------------------

## 45. Export

`Himpunan All` should provide:

``` text
Export Excel
```

Export should contain the currently selected reporting period and
calculated values.

Exact visual replication of the legacy Excel file is not required.

Correct values are more important than legacy formatting.

------------------------------------------------------------------------

## 46. Recommended Pages / Routes

Framework-specific route syntax may vary.

Suggested information architecture:

``` text
/login

/dashboard

/tracking/pixel
/tracking/pixel/snapshots/:id

/imports
/imports/new
/imports/:id

/unattributed

/reports/himpunan-all
/reports/daily/:date

/master/ad-accounts
/master/meta-campaigns
/master/landing-pages

/settings
```

------------------------------------------------------------------------

## 47. API / Service Boundaries

Even if implemented as a full-stack monolith, keep business logic
separated.

Recommended services:

``` text
ImportService
AttributionService
TransactionService
SnapshotService
MetricsService
DailyReportService
CampaignService
```

Do not place calculation logic only in frontend components.

Backend must be authoritative for formulas.

------------------------------------------------------------------------

## 48. Metrics Service

Centralize formulas.

Example conceptual interface:

``` text
calculateMetaRoas(conversionValue, spend)
calculateWebsiteRoas(websiteRevenue, spend)
calculateSuccessRoas(successRevenue, spend)

calculateLeadGap(metaLeads, webLeads)
calculateTrackingGapRate(metaLeads, webLeads)

calculateWebsiteRevenue(successRevenue, waitingRevenue)
calculateSuccessRevenueRate(successRevenue, websiteRevenue)

calculateAcquisitionGap(metaLeads, websiteAcquisition)
calculateSuccessAcquisitionRate(successLeads, websiteAcquisition)
```

All pages/reports must use the same formula implementation.

------------------------------------------------------------------------

## 49. Import Service Flow

``` text
receive workbook
    ↓
validate workbook
    ↓
detect header/data rows
    ↓
normalize values
    ↓
validate transactions
    ↓
resolve UTM attribution
    ↓
build preview
    ↓
USER CONFIRMATION
    ↓
transactional database commit
    ↓
upsert transactions
    ↓
save import record
    ↓
return import summary
```

Preview must not partially modify production data.

------------------------------------------------------------------------

## 50. Attribution Service Flow

``` text
transaction UTM
      ↓
known exact mapping?
      ├─ yes → assign Meta Campaign
      └─ no
          ↓
      safe configured fallback?
          ├─ yes → assign
          └─ no → Unattributed
```

Mappings should be reusable.

Do not infer mappings from similar names without user confirmation.

------------------------------------------------------------------------

## 51. Snapshot Service Flow

``` text
selected date
      ↓
load active campaigns
      ↓
load website attribution state
      ↓
user enters Meta metrics
      ↓
validate
      ↓
calculate campaign metrics
      ↓
capture website counters
      ↓
save immutable snapshot
      ↓
calculate aggregate
```

------------------------------------------------------------------------

## 52. Daily Report Service

For selected date:

1. identify latest snapshot;
2. retrieve daily website transactions;
3. aggregate Success/Waiting;
4. aggregate revenue;
5. calculate Himpunan All metrics;
6. return both summary and drill-down references.

**Amended service semantics:**
- Website side = current canonical transaction truth
- Meta side = latest VALID frozen snapshot
- Coverage = authority to distinguish true zero from missing

Keep calculations server-authoritative. No frontend-only financial/reporting logic.

If no Meta snapshot exists, Meta-dependent metrics are `null`, not zero.

------------------------------------------------------------------------

## 53. Daily Detail

Route:

``` text
/reports/daily/:date/:landingPageId
```

**Current detail grain:**
Landing Page × Business Date

Daily detail summary uses the same Himpunan read model.

Campaign breakdown uses latest VALID snapshot and displays frozen:
`WEB Saat Snapshot`

Make the distinction clear:
- summary website values = current website truth
- campaign `WEB Saat Snapshot` = frozen snapshot-time value

Do not present those as interchangeable.

Sections:

### Revenue

``` text
Success
Waiting
Website Total
Meta Conversion Value
Difference
```

### Acquisition

``` text
Meta Leads
Website Leads
Gap
Tracking Gap %
```

### ROAS

``` text
Meta ROAS
Website ROAS
Success ROAS
```

### Breakdown

-   by Landing Page;
-   by Meta Campaign.

Each website-derived row should support drill-down where useful.

------------------------------------------------------------------------

## 54. Example --- Website Import

Given:

``` text
Landing Page:
SAATNYA KITA PEDULI SUDAN

Transactions:
71

Success:
54

Waiting:
17

Attributed:
70

Unattributed:
1
```

The system should produce:

``` text
Total Leads       71
Success Leads     54
Waiting Leads     17
Attributed        70
Unattributed       1
```

with campaign-level attribution derived from UTM mappings.

These numbers are illustrative/test-fixture values, not hard-coded
product values.

------------------------------------------------------------------------

## 55. Example --- Snapshot

Example campaign:

``` text
Account:
Adspro 1451

Campaign:
SUDAN - ANAK GENDONG NANGIS

Meta Leads:
18

Web Leads:
11

Spend:
671334

Meta Conversion Value:
1866465
```

Calculated:

``` text
Lead Gap =
18 - 11
= 7

Meta ROAS =
1866465 / 671334
≈ 2.78
```

This is a useful acceptance-test fixture.

------------------------------------------------------------------------

## 56. Example --- Tracking Gap

Given:

``` text
Meta Leads = 51
Actual Web Leads = 30
```

``` text
Gap =
51 - 30
= 21
```

``` text
Gap % =
21 / 51
≈ 41.18%
```

The implementation should reproduce the legacy calculation where the
relevant Web total is defined by the report context.

------------------------------------------------------------------------


## 57. Testing Requirements

### Unit Tests

Required for:

-   ROAS formulas;
-   gap formulas;
-   zero-denominator behavior;
-   transaction status aggregation;
-   UTM attribution;
-   duplicate invoice handling;
-   Waiting → Success update;
-   latest-snapshot selection;
-   daily report calculations;
-   coverage + zero;
-   coverage + transactions;
-   no coverage + transactions;
-   no coverage + no transactions;
-   repeated coverage;
-   pending/aborted/legacy-null coverage;
-   zero denominator;
-   latest VALID snapshot;
-   VOID fallback;
-   WAITING → SUCCESS current-state reporting;
-   transaction audit drill-down;
-   Excel export;
-   authorization.

### Import Tests

Include:

-   valid workbook;
-   repeated workbook;
-   updated transaction status;
-   blank UTM;
-   unknown UTM;
-   unknown payment status;
-   malformed workbook;
-   missing required columns;
-   authoritative zero import;
-   missing import.

### Integration Tests

Critical flows:

``` text
Authentication
→ Master Data
→ Upload Website Export
→ Preview
→ Confirm Import
→ Attribution
→ Analisa Pixel
→ Save Snapshot
→ Dashboard
→ Himpunan All
→ Daily Detail
→ Transaction Drill-Down
→ Excel Export
```

Include:
- real PostgreSQL verification
- end-to-end operational workflow

------------------------------------------------------------------------

## 58. Acceptance Criteria --- Import

Import feature is complete when:

-   user can select date and Landing Page;
-   user can upload `.xlsx`;
-   application parses source transactions;
-   preview appears before commit;
-   Success/Waiting counts are correct;
-   revenue totals are correct;
-   UTM attribution breakdown appears;
-   unattributed count appears;
-   user can cancel safely;
-   confirmed import performs idempotent upsert;
-   result shows new/updated/unchanged counts;
-   repeated upload does not duplicate invoices;
-   operator explicitly selects Tanggal Data / coverage business date;
-   pending batch persists coverage date;
-   confirmation establishes coverage;
-   zero-transaction confirmed import can establish authoritative zero;
-   legacy imports are not silently backfilled/inferred.

------------------------------------------------------------------------

## 59. Acceptance Criteria --- Analisa Pixel

Complete when:

-   active campaigns appear;
-   website import freshness is visible;
-   Web Leads populate automatically when data exists;
-   missing website import is not displayed as zero;
-   user only needs to enter Meta Leads, Spend, Conversion Value;
-   Gap calculates automatically;
-   ROAS calculates automatically;
-   snapshot timestamp is automatic;
-   snapshot can be saved;
-   previous snapshots remain accessible;
-   aggregate snapshot metrics are correct;
-   authoritative coverage + zero transactions → Web Leads = 0 → snapshot allowed;
-   no authoritative coverage → Web Leads = missing → snapshot save blocked;
-   Preserve latest/VALID history behavior.

------------------------------------------------------------------------

## 60. Acceptance Criteria --- Himpunan All

Complete when:

-   one row per Landing Page × Business Date;
-   website Success/Waiting totals are automatic;
-   latest daily Meta snapshot is used;
-   formulas reproduce agreed legacy calculations;
-   zero denominators display `—`;
-   user can open Daily Detail;
-   user can export selected report to Excel (required V1, planned Phase 7.6);
-   coverage-only zero rows;
-   transaction-backed legacy rows;
-   snapshot-only rows with missing website metrics;
-   latest VALID Meta authority;
-   current website transaction truth;
-   zero vs missing rendering;

------------------------------------------------------------------------

## 61. Acceptance Criteria --- Attribution

Complete when:

-   known UTM signatures resolve automatically;
-   raw UTM data is preserved;
-   unknown UTM remains unattributed;
-   user can manually map unattributed UTM;
-   mapping can be applied to matching transactions;
-   historical transactions can be re-evaluated safely;
-   no fuzzy attribution occurs without confirmation.

------------------------------------------------------------------------


## 62. Implementation Roadmap

Phase 1 — Foundation
STATUS: CLOSED / FROZEN

Phase 2 — Master Data
STATUS: CLOSED / FROZEN

Phase 3 — Website Import
STATUS: CLOSED / FROZEN

Phase 4 — Attribution
STATUS: CLOSED / FROZEN

Phase 5 — Analisa Pixel / Snapshot
STATUS: CLOSED / FROZEN

Phase 6 — Himpunan All / Daily Detail
STATUS: CLOSED / FROZEN

Phase 7 — V1 Completion & Production Readiness
STATUS: IN PROGRESS

### 62.1 PHASE 7.0 — V1 GAP AUDIT
**Status: COMPLETE**

**Purpose:** reconcile original PRD requirements against implemented V1 and identify remaining production-completion gaps.
Identified remaining areas:
- authoritative import coverage
- Dashboard
- aggregate-to-transaction audit drill-down
- Excel export
- hardening
- real PostgreSQL verification
- E2E operational verification
- final acceptance

### 62.2 PHASE 7.1 — AUTHORITATIVE IMPORT COVERAGE
**Status: CLOSED / FROZEN**

**Sub-checkpoints:**
- 7.1A Coverage Contract & Design (COMPLETE)
- 7.1B Import Coverage Persistence (COMPLETE, commit: 7ed15df)
- 7.1C Analisa Pixel / Snapshot Coverage Integration (COMPLETE, commit: 577e406)
- 7.1D Himpunan All Coverage Integration (COMPLETE, commit: 591112d)

**Purpose:** establish explicit completeness authority so the system can distinguish true zero from not imported/missing.

### 62.3 PHASE 7.2 — DASHBOARD READ MODEL
**Status: PLANNED**

**Purpose:** Build the server-authoritative read model for the Dashboard.
Must support selected business date and required overview metrics: Meta Leads, Web Leads, Tracking Gap, Ad Spend, Meta Conversion Value, Website Revenue, Meta ROAS, Website ROAS, Success ROAS.
Must support campaign performance rows: Ad Account, Meta Campaign, Meta Leads, Web Leads, Gap, Spend, Meta Conversion Value, Meta ROAS, Status.
Authority must reuse frozen V1 semantics rather than invent parallel calculations. Coverage/missing semantics must remain consistent with Phase 7.1.
No UI implementation belongs in 7.2 except technical scaffolding strictly necessary for the read model.

### 62.4 PHASE 7.3 — DASHBOARD OPERATIONAL UI
**Status: PLANNED**

**Purpose:** Implement `/dashboard` as the operational answer to: How are ads performing today and is tracking healthy?
Required: date selector, overview cards, ROAS cards, campaign performance table, latest snapshot context, zero vs missing distinction, responsive operational states.
Avoid unnecessary chart-heavy design. Campaign/metric interactions must prepare for drill-down without duplicating audit logic.

### 62.5 PHASE 7.4 — TRANSACTION AUDIT / DRILL-DOWN READ MODEL
**Status: PLANNED**

**Purpose:** Provide server-authoritative provenance from aggregate website metrics to underlying current transactions.
Required use cases include: Web Leads, Success Leads, Waiting Leads, Website Revenue, Success Revenue, Waiting Revenue, Unattributed.
The read model must allow the operator to answer: Where did this number come from?
Requirements: pagination, deterministic filtering, Landing Page/date scope, relevant status scope, transaction identifiers, monetary contribution, attribution state where relevant.
Do not make aggregate numbers depend on the drill-down implementation.

### 62.6 PHASE 7.5 — TRANSACTION AUDIT / DRILL-DOWN UI
**Status: PLANNED**

**Purpose:** Connect Dashboard/Daily Report aggregate metrics to transaction-level audit views.
Required: clear source metric context, filtered transaction list, pagination, transaction detail/provenance, links to Unattributed workflow where applicable.
Preserve privacy and avoid exposing unnecessary transaction PII.

### 62.7 PHASE 7.6 — HIMpunan ALL EXCEL EXPORT
**Status: PLANNED**

**Purpose:** Complete the existing V1 acceptance requirement: Export Excel.
Export must represent: currently selected reporting filters/period, same server-authoritative Himpunan calculations, same zero-vs-missing semantics, deterministic row ordering.
Correct data is more important than visual replication of legacy Excel. Do not create a second calculation implementation specifically for export.

### 62.8 PHASE 7.7 — V1 HARDENING
**Status: PLANNED**

**Scope:** permission regression, validation/error states, security review, upload safety, query/performance review, pagination review, auditability review, lint/format debt assessment, build/config review, production-facing empty states.
Do not expand into V2 features. Existing baseline technical debt must be classified separately from regressions.

### 62.9 PHASE 7.8 — REAL POSTGRESQL VERIFICATION
**Status: PLANNED**

**Purpose:** Verify database-dependent behavior against a real PostgreSQL instance rather than mocks alone.
Include: migrations from clean database, schema constraints, import transaction atomicity, invoice concurrency/idempotency, coverage queries, attribution queries, snapshot transactions/locking, replacement/VOID behavior, Himpunan report SQL, query compatibility.
This phase verifies frozen contracts; it must not silently redesign them.

### 62.10 PHASE 7.9 — END-TO-END OPERATIONAL VERIFICATION
**Status: PLANNED**

**Required V1 workflow:** Authentication → Master Data → Upload Website Export → Preview → Confirm Import → Attribution → Analisa Pixel → Save Snapshot → Dashboard → Himpunan All → Daily Detail → Transaction Drill-Down → Excel Export.
Test at minimum: normal transaction import, WAITING → SUCCESS re-import, unattributed transaction, reusable mapping, authoritative zero import, missing import, multiple intraday snapshots, VOID/replacement, latest-valid reporting, ADMIN permissions, OPERATOR permissions.
Prefer production-like PostgreSQL-backed verification.

### 62.11 PHASE 7.10 — V1 FINAL ACCEPTANCE
**Status: PLANNED**

This is not a feature-development phase.
**Purpose:** verify every V1 acceptance criterion and Definition of Done against the final implementation.
Required: PRD acceptance matrix, unresolved-defect review, known limitation register, production-readiness verdict, final repository integrity check, final migration verification, final test/build verification.
V1 may only be declared complete after 7.10 acceptance.

------------------------------------------------------------------------

## 63. Definition of Done

V1 is considered done when an operator can complete the daily
operational workflow without manually maintaining either the
`Analisa Pixel` or `Himpunan All` Excel sheets.

Specifically:

``` text
Website export
→ Upload with explicit coverage date
→ Preview
→ Confirm
→ Attribution
→ Meta data entry
→ Save snapshot
→ Dashboard
→ Himpunan All
→ Daily Detail
→ Transaction audit drill-down
→ Excel export
```

must work end-to-end.

Also require:
- correct zero-vs-missing behavior
- historical snapshot preservation
- current website truth
- authorization
- real PostgreSQL verification
- end-to-end verification

------------------------------------------------------------------------

## 64. Implementation Guidance for Coding Agent

This PRD describes product behavior, not a mandate for a particular
framework.

The implementation agent should:

1.  inspect the existing repository before choosing architecture;
2.  reuse existing conventions when a project already exists;
3.  keep business calculations server-side;
4.  use database transactions for import commits;
5.  write migrations rather than manually modifying production schema;
6.  add automated tests alongside critical business logic;
7.  avoid premature Meta API integration;
8.  avoid adding features outside V1 unless required technically;
9.  preserve raw imported values;
10. prefer explicit, auditable behavior over clever inference.

When a requirement is ambiguous and affects financial/reporting
correctness, do **not** silently invent a rule. Isolate the ambiguity
behind a clearly named configuration/service and document it.

------------------------------------------------------------------------

## 65. Open Verification Items Before Production

The following architectural and business decisions have been resolved and aligned with the frozen implementation baseline:

### A. Canonical Revenue Field
**RESOLVED**
Canonical website revenue field = `Total`.
The system uses exactly this canonical field for reporting; other monetary export columns are not used for canonical website revenue.

### B. Timezone
**RESOLVED**
Business and reporting timezone is strictly `Asia/Jakarta` (UTC+7).
Day boundaries, coverage date bounds, and transaction grouping follow `Asia/Jakarta`.

### C. UTM Semantic Meaning
**RESOLVED (Neutral Semantics)**
Raw UTM values (`utm_id`, `utm_term`, `utm_campaign`, `utm_content`) are treated as stable attribution identifiers and signature components.
Do not assume `utm_id = Meta Campaign ID` or `utm_term = Meta Ad Set ID` until externally verified. Field names and schemas remain neutral.

### D. Payment Status Universe
**RESOLVED**
Current V1 recognized statuses: `SUCCESS`, `WAITING`. Unknown statuses remain preserved/rejected according to the import validation contract; do not silently normalize.

### E. Snapshot Website State
**RESOLVED**
Campaign `websiteLeads` is frozen at snapshot save time; exact transaction and version membership provenance is retained via `pixel_snapshot_memberships`.
Snapshot items do not freeze success/waiting counts or revenue. Current Himpunan website reporting remains current-state transaction truth.

### F. Reporting Date vs Coverage Date
**RESOLVED**
Transaction reporting date follows transaction timestamp rendered/grouped in `Asia/Jakarta`.
Do not confuse transaction reporting date with `coverageBusinessDate`: `coverageBusinessDate` is explicit import completeness authority for a Landing Page × Business Date, independent of whether transactions exist. Zero-transaction confirmed imports can establish authoritative coverage. Legacy imports without `coverageBusinessDate` are not retroactively inferred.

------------------------------------------------------------------------

## 66. Future V2 Direction

Not part of implementation now.

Potential V2:

``` text
Meta Marketing API
        ↓
Automatic campaign discovery
Automatic Meta Leads
Automatic Spend
Automatic Conversion Value
        ↓
Website import/API
        ↓
Fully automated reconciliation
```

The V1 database should therefore avoid coupling snapshots to manual
entry as a permanent assumption. A future `source` field may
distinguish:

``` text
manual
meta_api
```

------------------------------------------------------------------------


------------------------------------------------------------------------

## 67. Implementation Status / Changelog

- **PRD 1.0:** Original V1 product specification.
- **PRD 1.1:** Alignment through implementation baseline 591112d. Added authoritative import coverage contract. Clarified zero vs missing. Aligned snapshot/report authority. Updated Himpunan grain. Resolved implementation decisions. Replaced original Phase 7 with Phase 7.0–7.10 completion roadmap.

# Final Product Principle

**The application is a reconciliation system, not merely an Excel
viewer.**

Website transactions are the auditable website-side source of truth.

Meta snapshots represent Meta-side reported performance.

UTM mappings connect both sides.

Every calculated metric must be reproducible from stored source data, and every aggregate website number should be traceable back to its underlying transactions.

**Additionally:**
- confirmed import coverage = completeness authority
- distinguishing authoritative zero from missing website data
