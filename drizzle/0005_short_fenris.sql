CREATE TYPE "public"."transaction_attribution_trigger" AS ENUM('IMPORT_EVALUATION', 'MAPPING_CREATED', 'MAPPING_UPDATED', 'MAPPING_DEACTIVATED', 'TRANSACTION_UPDATED', 'MANUAL_REEVALUATION');--> statement-breakpoint
CREATE TABLE "transaction_attribution_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"website_transaction_id" uuid NOT NULL,
	"transaction_version_id" uuid NOT NULL,
	"from_meta_campaign_id" uuid,
	"to_meta_campaign_id" uuid,
	"attribution_mapping_id" uuid,
	"trigger" "transaction_attribution_trigger" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "transaction_attribution_history_to_state_check" CHECK (("transaction_attribution_history"."to_meta_campaign_id" IS NULL AND "transaction_attribution_history"."attribution_mapping_id" IS NULL) OR ("transaction_attribution_history"."to_meta_campaign_id" IS NOT NULL AND "transaction_attribution_history"."attribution_mapping_id" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "attribution_mappings" DROP CONSTRAINT "attribution_mappings_meta_campaign_id_meta_campaigns_id_fk";
--> statement-breakpoint
DROP INDEX "attribution_mappings_active_signature_unique";--> statement-breakpoint

-- BACKFILL START
ALTER TABLE "attribution_mappings" ADD COLUMN "landing_page_id" uuid;--> statement-breakpoint
UPDATE "attribution_mappings" SET "landing_page_id" = "meta_campaigns"."landing_page_id" FROM "meta_campaigns" WHERE "attribution_mappings"."meta_campaign_id" = "meta_campaigns"."id";--> statement-breakpoint
ALTER TABLE "attribution_mappings" ALTER COLUMN "landing_page_id" SET NOT NULL;--> statement-breakpoint
-- BACKFILL END

ALTER TABLE "website_transactions" ADD COLUMN "meta_campaign_id" uuid;--> statement-breakpoint
ALTER TABLE "website_transactions" ADD COLUMN "attribution_mapping_id" uuid;--> statement-breakpoint

-- UNIQUE CONSTRAINTS FIRST
ALTER TABLE "attribution_mappings" ADD CONSTRAINT "attribution_mappings_id_campaign_unique" UNIQUE("id","meta_campaign_id");--> statement-breakpoint
ALTER TABLE "meta_campaigns" ADD CONSTRAINT "meta_campaigns_id_landing_page_unique" UNIQUE("id","landing_page_id");--> statement-breakpoint
ALTER TABLE "website_transaction_versions" ADD CONSTRAINT "website_transaction_versions_id_tx_unique" UNIQUE("id","website_transaction_id");--> statement-breakpoint

-- FOREIGN KEYS
ALTER TABLE "transaction_attribution_history" ADD CONSTRAINT "transaction_attribution_history_from_meta_campaign_id_meta_campaigns_id_fk" FOREIGN KEY ("from_meta_campaign_id") REFERENCES "public"."meta_campaigns"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transaction_attribution_history" ADD CONSTRAINT "transaction_attribution_history_to_meta_campaign_id_meta_campaigns_id_fk" FOREIGN KEY ("to_meta_campaign_id") REFERENCES "public"."meta_campaigns"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transaction_attribution_history" ADD CONSTRAINT "transaction_attribution_history_attribution_mapping_id_attribution_mappings_id_fk" FOREIGN KEY ("attribution_mapping_id") REFERENCES "public"."attribution_mappings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transaction_attribution_history" ADD CONSTRAINT "transaction_attribution_history_version_tx_fk" FOREIGN KEY ("transaction_version_id","website_transaction_id") REFERENCES "public"."website_transaction_versions"("id","website_transaction_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transaction_attribution_history" ADD CONSTRAINT "transaction_attribution_history_mapping_campaign_fk" FOREIGN KEY ("attribution_mapping_id","to_meta_campaign_id") REFERENCES "public"."attribution_mappings"("id","meta_campaign_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attribution_mappings" ADD CONSTRAINT "attribution_mappings_campaign_lp_fk" FOREIGN KEY ("meta_campaign_id","landing_page_id") REFERENCES "public"."meta_campaigns"("id","landing_page_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "website_transactions" ADD CONSTRAINT "website_transactions_meta_campaign_id_meta_campaigns_id_fk" FOREIGN KEY ("meta_campaign_id") REFERENCES "public"."meta_campaigns"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "website_transactions" ADD CONSTRAINT "website_transactions_mapping_campaign_fk" FOREIGN KEY ("attribution_mapping_id","meta_campaign_id") REFERENCES "public"."attribution_mappings"("id","meta_campaign_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint

CREATE INDEX "transaction_attribution_history_tx_idx" ON "transaction_attribution_history" USING btree ("website_transaction_id");--> statement-breakpoint
CREATE INDEX "transaction_attribution_history_created_at_idx" ON "transaction_attribution_history" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "attribution_mappings_landing_page_idx" ON "attribution_mappings" USING btree ("landing_page_id");--> statement-breakpoint
CREATE INDEX "website_transactions_meta_campaign_idx" ON "website_transactions" USING btree ("meta_campaign_id");--> statement-breakpoint
CREATE INDEX "website_transactions_mapping_idx" ON "website_transactions" USING btree ("attribution_mapping_id");--> statement-breakpoint
CREATE UNIQUE INDEX "attribution_mappings_active_signature_unique" ON "attribution_mappings" USING btree ("landing_page_id","signature_hash") WHERE "attribution_mappings"."status" = 'ACTIVE';--> statement-breakpoint
ALTER TABLE "website_transactions" ADD CONSTRAINT "website_transactions_attribution_state_check" CHECK (("website_transactions"."meta_campaign_id" IS NULL AND "website_transactions"."attribution_mapping_id" IS NULL) OR ("website_transactions"."meta_campaign_id" IS NOT NULL AND "website_transactions"."attribution_mapping_id" IS NOT NULL));