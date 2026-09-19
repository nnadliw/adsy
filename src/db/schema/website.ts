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
  check,
  foreignKey,
  unique,
  date,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

import { users } from "@/db/schema/auth";
import {
  landingPages,
  metaCampaigns,
  attributionMappings,
} from "@/db/schema/master-data";

export const importBatchStatusEnum = pgEnum("import_batch_status", [
  "PENDING_REVIEW",
  "CONFIRMED",
  "ABORTED",
]);

export const websiteTransactionStatusEnum = pgEnum(
  "website_transaction_status",
  ["SUCCESS", "WAITING"],
);

export const transactionAttributionTriggerEnum = pgEnum(
  "transaction_attribution_trigger",
  [
    "IMPORT_EVALUATION",
    "MAPPING_CREATED",
    "MAPPING_UPDATED",
    "MAPPING_DEACTIVATED",
    "TRANSACTION_UPDATED",
    "MANUAL_REEVALUATION",
  ],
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
    coverageBusinessDate: date("coverage_business_date"),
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
    index("import_batches_coverage_idx").on(
      table.landingPageId,
      table.coverageBusinessDate,
      table.status,
    ),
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

    metaCampaignId: uuid("meta_campaign_id").references(
      () => metaCampaigns.id,
      { onDelete: "restrict" },
    ),
    attributionMappingId: uuid("attribution_mapping_id"),

    ...timestamps,
  },
  (table) => {
    return [
      uniqueIndex("website_transactions_invoice_id_unique").on(table.invoiceId),
      index("website_transactions_status_idx").on(table.status),
      index("website_transactions_import_batch_idx").on(table.importBatchId),
      index("website_transactions_transaction_date_idx").on(
        table.transactionDate,
      ),
      index("website_transactions_meta_campaign_idx").on(table.metaCampaignId),
      index("website_transactions_mapping_idx").on(table.attributionMappingId),

      foreignKey({
        columns: [table.attributionMappingId, table.metaCampaignId],
        foreignColumns: [
          attributionMappings.id,
          attributionMappings.metaCampaignId,
        ],
        name: "website_transactions_mapping_campaign_fk",
      }).onDelete("restrict"),

      check(
        "website_transactions_attribution_state_check",
        sql`(${table.metaCampaignId} IS NULL AND ${table.attributionMappingId} IS NULL) OR (${table.metaCampaignId} IS NOT NULL AND ${table.attributionMappingId} IS NOT NULL)`,
      ),
    ];
  },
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
  (table) => {
    return [
      unique("website_transaction_versions_id_tx_unique").on(
        table.id,
        table.websiteTransactionId,
      ),
      index("website_transaction_versions_tx_idx").on(
        table.websiteTransactionId,
      ),
      index("website_transaction_versions_batch_idx").on(table.importBatchId),
      index("website_transaction_versions_created_at_idx").on(table.createdAt),
    ];
  },
);

export const transactionAttributionHistory = pgTable(
  "transaction_attribution_history",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    websiteTransactionId: uuid("website_transaction_id").notNull(),
    transactionVersionId: uuid("transaction_version_id").notNull(),
    fromMetaCampaignId: uuid("from_meta_campaign_id").references(
      () => metaCampaigns.id,
      { onDelete: "restrict" },
    ),
    toMetaCampaignId: uuid("to_meta_campaign_id").references(
      () => metaCampaigns.id,
      { onDelete: "restrict" },
    ),
    attributionMappingId: uuid("attribution_mapping_id").references(
      () => attributionMappings.id,
      { onDelete: "restrict" },
    ),
    trigger: transactionAttributionTriggerEnum("trigger").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => {
    return [
      index("transaction_attribution_history_tx_idx").on(
        table.websiteTransactionId,
      ),
      index("transaction_attribution_history_created_at_idx").on(
        table.createdAt,
      ),

      foreignKey({
        columns: [table.transactionVersionId, table.websiteTransactionId],
        foreignColumns: [
          websiteTransactionVersions.id,
          websiteTransactionVersions.websiteTransactionId,
        ],
        name: "transaction_attribution_history_version_tx_fk",
      }).onDelete("restrict"),

      foreignKey({
        columns: [table.attributionMappingId, table.toMetaCampaignId],
        foreignColumns: [
          attributionMappings.id,
          attributionMappings.metaCampaignId,
        ],
        name: "transaction_attribution_history_mapping_campaign_fk",
      }).onDelete("restrict"),

      check(
        "transaction_attribution_history_to_state_check",
        sql`(${table.toMetaCampaignId} IS NULL AND ${table.attributionMappingId} IS NULL) OR (${table.toMetaCampaignId} IS NOT NULL AND ${table.attributionMappingId} IS NOT NULL)`,
      ),
    ];
  },
);
