import {
  bigint,
  check,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  foreignKey,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

import { users } from "@/db/schema/auth";
import { landingPages, metaCampaigns } from "@/db/schema/master-data";
import { websiteTransactionVersions } from "@/db/schema/website";

export const pixelSnapshotStatusEnum = pgEnum("pixel_snapshot_status", [
  "VALID",
  "VOID",
]);

export const pixelSnapshots = pgTable(
  "pixel_snapshots",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    landingPageId: uuid("landing_page_id")
      .notNull()
      .references(() => landingPages.id, { onDelete: "restrict" }),
    businessDate: date("business_date").notNull(),
    capturedAt: timestamp("captured_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    status: pixelSnapshotStatusEnum("status").notNull().default("VALID"),
    replacesSnapshotId: uuid("replaces_snapshot_id"),
    createdBy: text("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    voidedAt: timestamp("voided_at", { withTimezone: true }),
    voidedBy: text("voided_by").references(() => users.id, {
      onDelete: "restrict",
    }),
    voidReason: text("void_reason"),
  },
  (table) => {
    return [
      uniqueIndex("pixel_snapshots_replacement_unique")
        .on(table.replacesSnapshotId)
        .where(sql`${table.replacesSnapshotId} IS NOT NULL`),

      check(
        "pixel_snapshots_void_metadata_check",
        sql`(
          (${table.status} = 'VALID' AND ${table.voidedAt} IS NULL AND ${table.voidedBy} IS NULL AND ${table.voidReason} IS NULL)
          OR
          (${table.status} = 'VOID' AND ${table.voidedAt} IS NOT NULL AND ${table.voidedBy} IS NOT NULL AND ${table.voidReason} IS NOT NULL AND trim(${table.voidReason}) <> '')
        )`,
      ),

      index("pixel_snapshots_latest_valid_idx")
        .on(
          table.landingPageId,
          table.businessDate,
          table.capturedAt.desc(),
          table.id.desc(),
        )
        .where(sql`${table.status} = 'VALID'`),

      foreignKey({
        columns: [table.replacesSnapshotId],
        foreignColumns: [table.id],
        name: "pixel_snapshots_replaces_fk",
      }).onDelete("restrict"),
    ];
  },
);

export const pixelSnapshotItems = pgTable(
  "pixel_snapshot_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    snapshotId: uuid("snapshot_id")
      .notNull()
      .references(() => pixelSnapshots.id, { onDelete: "restrict" }),
    metaCampaignId: uuid("meta_campaign_id")
      .notNull()
      .references(() => metaCampaigns.id, { onDelete: "restrict" }),
    metaLeads: integer("meta_leads").notNull(),
    spend: bigint("spend", { mode: "bigint" }).notNull(),
    metaConversionValue: bigint("meta_conversion_value", {
      mode: "bigint",
    }).notNull(),
    websiteLeads: integer("website_leads").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("pixel_snapshot_items_snapshot_campaign_unique").on(
      table.snapshotId,
      table.metaCampaignId,
    ),
    unique("pixel_snapshot_items_id_snapshot_unique").on(
      table.id,
      table.snapshotId,
    ),
    check(
      "pixel_snapshots_items_meta_leads_check",
      sql`${table.metaLeads} >= 0`,
    ),
    check("pixel_snapshots_items_spend_check", sql`${table.spend} >= 0`),
    check(
      "pixel_snapshots_items_meta_conversion_value_check",
      sql`${table.metaConversionValue} >= 0`,
    ),
    check(
      "pixel_snapshots_items_website_leads_check",
      sql`${table.websiteLeads} >= 0`,
    ),
  ],
);

export const pixelSnapshotMemberships = pgTable(
  "pixel_snapshot_memberships",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    snapshotId: uuid("snapshot_id")
      .notNull()
      .references(() => pixelSnapshots.id, { onDelete: "restrict" }),
    snapshotItemId: uuid("snapshot_item_id").notNull(),
    websiteTransactionId: uuid("website_transaction_id").notNull(),
    transactionVersionId: uuid("transaction_version_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("pixel_snapshot_memberships_snapshot_tx_unique").on(
      table.snapshotId,
      table.websiteTransactionId,
    ),

    foreignKey({
      columns: [table.snapshotItemId, table.snapshotId],
      foreignColumns: [pixelSnapshotItems.id, pixelSnapshotItems.snapshotId],
      name: "pixel_snapshot_memberships_item_snapshot_fk",
    }).onDelete("restrict"),

    foreignKey({
      columns: [table.transactionVersionId, table.websiteTransactionId],
      foreignColumns: [
        websiteTransactionVersions.id,
        websiteTransactionVersions.websiteTransactionId,
      ],
      name: "pixel_snapshot_memberships_tx_version_fk",
    }).onDelete("restrict"),
  ],
);
