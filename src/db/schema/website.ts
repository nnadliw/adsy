import {
  bigint,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  jsonb,
} from "drizzle-orm/pg-core";

import { users } from "@/db/schema/auth";
import { landingPages } from "@/db/schema/master-data";

export const importBatchStatusEnum = pgEnum("import_batch_status", [
  "PENDING_REVIEW",
  "CONFIRMED",
  "ABORTED",
]);

export const websiteTransactionStatusEnum = pgEnum(
  "website_transaction_status",
  ["SUCCESS", "WAITING"],
);

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

export const importBatches = pgTable(
  "import_batches",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    landingPageId: uuid("landing_page_id")
      .notNull()
      .references(() => landingPages.id, { onDelete: "restrict" }),
    fileName: text("file_name").notNull(),
    storageKey: text("storage_key").notNull(),
    fileTimestamp: timestamp("file_timestamp", { withTimezone: true }),
    uploadedBy: text("uploaded_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    status: importBatchStatusEnum("status").notNull().default("PENDING_REVIEW"),

    // Validation Counters
    totalRows: integer("total_rows").notNull().default(0),
    validCount: integer("valid_count").notNull().default(0),
    rejectedCount: integer("rejected_count").notNull().default(0),

    // Mutation Counters
    insertedCount: integer("inserted_count").notNull().default(0),
    updatedCount: integer("updated_count").notNull().default(0),
    unchangedCount: integer("unchanged_count").notNull().default(0),
    staleCount: integer("stale_count").notNull().default(0),
    conflictCount: integer("conflict_count").notNull().default(0),

    // Staged Parser Output
    stagedData: jsonb("staged_data"),
    reconciliationOutcomes: jsonb("reconciliation_outcomes"),

    ...timestamps,
  },
  (table) => [
    index("import_batches_landing_page_idx").on(table.landingPageId),
    index("import_batches_status_idx").on(table.status),
    index("import_batches_uploaded_by_idx").on(table.uploadedBy),
  ],
);

export const websiteTransactions = pgTable(
  "website_transactions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    invoiceId: text("invoice_id").notNull(),
    transactionDate: timestamp("transaction_date", {
      withTimezone: true,
    }).notNull(),
    status: websiteTransactionStatusEnum("status").notNull(),
    rawPaymentStatus: text("raw_payment_status").notNull(),
    revenue: bigint("revenue", { mode: "bigint" }).notNull(),

    rawUtmSource: text("raw_utm_source"),
    rawUtmMedium: text("raw_utm_medium"),
    rawUtmCampaign: text("raw_utm_campaign"),
    rawUtmTerm: text("raw_utm_term"),
    rawUtmContent: text("raw_utm_content"),
    rawUtmId: text("raw_utm_id"),

    sourceProgram: text("source_program"),
    sourceRowNumber: integer("source_row_number").notNull(),
    sourceExportTimestamp: timestamp("source_export_timestamp", {
      withTimezone: true,
    }).notNull(),

    importBatchId: uuid("import_batch_id")
      .notNull()
      .references(() => importBatches.id, { onDelete: "restrict" }),

    ...timestamps,
  },
  (table) => [
    uniqueIndex("website_transactions_invoice_id_unique").on(table.invoiceId),
    index("website_transactions_status_idx").on(table.status),
    index("website_transactions_import_batch_idx").on(table.importBatchId),
    index("website_transactions_transaction_date_idx").on(
      table.transactionDate,
    ),
  ],
);

export const websiteTransactionVersions = pgTable(
  "website_transaction_versions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    websiteTransactionId: uuid("website_transaction_id")
      .notNull()
      .references(() => websiteTransactions.id, { onDelete: "restrict" }),
    importBatchId: uuid("import_batch_id")
      .notNull()
      .references(() => importBatches.id, { onDelete: "restrict" }),

    // Snapshot of canonical and raw state at the time of this version
    transactionDate: timestamp("transaction_date", {
      withTimezone: true,
    }).notNull(),
    status: websiteTransactionStatusEnum("status").notNull(),
    rawPaymentStatus: text("raw_payment_status").notNull(),
    revenue: bigint("revenue", { mode: "bigint" }).notNull(),

    rawUtmSource: text("raw_utm_source"),
    rawUtmMedium: text("raw_utm_medium"),
    rawUtmCampaign: text("raw_utm_campaign"),
    rawUtmTerm: text("raw_utm_term"),
    rawUtmContent: text("raw_utm_content"),
    rawUtmId: text("raw_utm_id"),

    sourceProgram: text("source_program"),
    sourceRowNumber: integer("source_row_number").notNull(),
    sourceExportTimestamp: timestamp("source_export_timestamp", {
      withTimezone: true,
    }).notNull(),

    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("website_transaction_versions_tx_idx").on(table.websiteTransactionId),
    index("website_transaction_versions_batch_idx").on(table.importBatchId),
    index("website_transaction_versions_created_at_idx").on(table.createdAt),
  ],
);
