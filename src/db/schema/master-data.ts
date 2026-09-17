import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  foreignKey,
  unique,
} from "drizzle-orm/pg-core";

import { users } from "@/db/schema/auth";
import type {
  NormalizedUtmSignature,
  RawUtmSignature,
  UtmField,
} from "@/modules/attribution/domain/signature";

export const entityStatusEnum = pgEnum("entity_status", ["ACTIVE", "INACTIVE"]);

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

export const adAccounts = pgTable(
  "ad_accounts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    status: entityStatusEnum("status").notNull().default("ACTIVE"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("ad_accounts_name_unique").on(sql`lower(${table.name})`),
    index("ad_accounts_status_idx").on(table.status),
  ],
);

export const landingPages = pgTable(
  "landing_pages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    status: entityStatusEnum("status").notNull().default("ACTIVE"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("landing_pages_name_unique").on(sql`lower(${table.name})`),
    index("landing_pages_status_idx").on(table.status),
  ],
);

export const metaCampaigns = pgTable(
  "meta_campaigns",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    adAccountId: uuid("ad_account_id")
      .notNull()
      .references(() => adAccounts.id, { onDelete: "restrict" }),
    landingPageId: uuid("landing_page_id")
      .notNull()
      .references(() => landingPages.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    status: entityStatusEnum("status").notNull().default("ACTIVE"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("meta_campaigns_account_name_unique").on(
      table.adAccountId,
      sql`lower(${table.name})`,
    ),
    unique("meta_campaigns_id_landing_page_unique").on(
      table.id,
      table.landingPageId,
    ),
    index("meta_campaigns_ad_account_idx").on(table.adAccountId),
    index("meta_campaigns_landing_page_idx").on(table.landingPageId),
    index("meta_campaigns_status_idx").on(table.status),
  ],
);

export const attributionMappings = pgTable(
  "attribution_mappings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    metaCampaignId: uuid("meta_campaign_id").notNull(),
    landingPageId: uuid("landing_page_id").notNull(),
    signatureFields: jsonb("signature_fields")
      .$type<readonly UtmField[]>()
      .notNull(),
    rawSignature: jsonb("raw_signature").$type<RawUtmSignature>().notNull(),
    normalizedSignature: jsonb("normalized_signature")
      .$type<NormalizedUtmSignature>()
      .notNull(),
    signatureHash: text("signature_hash").notNull(),
    normalizationVersion: integer("normalization_version").notNull().default(1),
    utmCampaignCaseInsensitive: boolean("utm_campaign_case_insensitive")
      .notNull()
      .default(false),
    status: entityStatusEnum("status").notNull().default("ACTIVE"),
    createdBy: text("created_by").references(() => users.id, {
      onDelete: "set null",
    }),
    updatedBy: text("updated_by").references(() => users.id, {
      onDelete: "set null",
    }),
    ...timestamps,
  },
  (table) => {
    return [
      // To allow the pointer-to-mapping DB check on websiteTransactions
      unique("attribution_mappings_id_campaign_unique").on(
        table.id,
        table.metaCampaignId,
      ),
      foreignKey({
        columns: [table.metaCampaignId, table.landingPageId],
        foreignColumns: [metaCampaigns.id, metaCampaigns.landingPageId],
        name: "attribution_mappings_campaign_lp_fk",
      }).onDelete("restrict"),
      check(
        "attribution_mappings_signature_fields_non_empty",
        sql`jsonb_array_length(${table.signatureFields}) > 0`,
      ),
      uniqueIndex("attribution_mappings_active_signature_unique")
        .on(table.landingPageId, table.signatureHash)
        .where(sql`${table.status} = 'ACTIVE'`),
      index("attribution_mappings_campaign_status_idx").on(
        table.metaCampaignId,
        table.status,
      ),
      index("attribution_mappings_signature_hash_idx").on(table.signatureHash),
      index("attribution_mappings_landing_page_idx").on(table.landingPageId),
    ];
  },
);
