CREATE TYPE "public"."pixel_snapshot_status" AS ENUM('VALID', 'VOID');--> statement-breakpoint
CREATE TABLE "pixel_snapshot_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"snapshot_id" uuid NOT NULL,
	"meta_campaign_id" uuid NOT NULL,
	"meta_leads" integer NOT NULL,
	"spend" bigint NOT NULL,
	"meta_conversion_value" bigint NOT NULL,
	"website_leads" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pixel_snapshot_items_snapshot_campaign_unique" UNIQUE("snapshot_id","meta_campaign_id"),
	CONSTRAINT "pixel_snapshot_items_id_snapshot_unique" UNIQUE("id","snapshot_id"),
	CONSTRAINT "pixel_snapshots_items_meta_leads_check" CHECK ("pixel_snapshot_items"."meta_leads" >= 0),
	CONSTRAINT "pixel_snapshots_items_spend_check" CHECK ("pixel_snapshot_items"."spend" >= 0),
	CONSTRAINT "pixel_snapshots_items_meta_conversion_value_check" CHECK ("pixel_snapshot_items"."meta_conversion_value" >= 0),
	CONSTRAINT "pixel_snapshots_items_website_leads_check" CHECK ("pixel_snapshot_items"."website_leads" >= 0)
);
--> statement-breakpoint
CREATE TABLE "pixel_snapshot_memberships" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"snapshot_id" uuid NOT NULL,
	"snapshot_item_id" uuid NOT NULL,
	"website_transaction_id" uuid NOT NULL,
	"transaction_version_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pixel_snapshot_memberships_snapshot_tx_unique" UNIQUE("snapshot_id","website_transaction_id")
);
--> statement-breakpoint
CREATE TABLE "pixel_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"landing_page_id" uuid NOT NULL,
	"business_date" date NOT NULL,
	"captured_at" timestamp with time zone DEFAULT now() NOT NULL,
	"status" "pixel_snapshot_status" DEFAULT 'VALID' NOT NULL,
	"replaces_snapshot_id" uuid,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"voided_at" timestamp with time zone,
	"voided_by" text,
	"void_reason" text,
	CONSTRAINT "pixel_snapshots_void_metadata_check" CHECK ((
          ("pixel_snapshots"."status" = 'VALID' AND "pixel_snapshots"."voided_at" IS NULL AND "pixel_snapshots"."voided_by" IS NULL AND "pixel_snapshots"."void_reason" IS NULL)
          OR
          ("pixel_snapshots"."status" = 'VOID' AND "pixel_snapshots"."voided_at" IS NOT NULL AND "pixel_snapshots"."voided_by" IS NOT NULL AND "pixel_snapshots"."void_reason" IS NOT NULL AND trim("pixel_snapshots"."void_reason") <> '')
        ))
);
--> statement-breakpoint
ALTER TABLE "pixel_snapshot_items" ADD CONSTRAINT "pixel_snapshot_items_snapshot_id_pixel_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."pixel_snapshots"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pixel_snapshot_items" ADD CONSTRAINT "pixel_snapshot_items_meta_campaign_id_meta_campaigns_id_fk" FOREIGN KEY ("meta_campaign_id") REFERENCES "public"."meta_campaigns"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pixel_snapshot_memberships" ADD CONSTRAINT "pixel_snapshot_memberships_snapshot_id_pixel_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."pixel_snapshots"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pixel_snapshot_memberships" ADD CONSTRAINT "pixel_snapshot_memberships_item_snapshot_fk" FOREIGN KEY ("snapshot_item_id","snapshot_id") REFERENCES "public"."pixel_snapshot_items"("id","snapshot_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pixel_snapshot_memberships" ADD CONSTRAINT "pixel_snapshot_memberships_tx_version_fk" FOREIGN KEY ("transaction_version_id","website_transaction_id") REFERENCES "public"."website_transaction_versions"("id","website_transaction_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pixel_snapshots" ADD CONSTRAINT "pixel_snapshots_landing_page_id_landing_pages_id_fk" FOREIGN KEY ("landing_page_id") REFERENCES "public"."landing_pages"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pixel_snapshots" ADD CONSTRAINT "pixel_snapshots_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pixel_snapshots" ADD CONSTRAINT "pixel_snapshots_voided_by_users_id_fk" FOREIGN KEY ("voided_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pixel_snapshots" ADD CONSTRAINT "pixel_snapshots_replaces_fk" FOREIGN KEY ("replaces_snapshot_id") REFERENCES "public"."pixel_snapshots"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "pixel_snapshots_replacement_unique" ON "pixel_snapshots" USING btree ("replaces_snapshot_id") WHERE "pixel_snapshots"."replaces_snapshot_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "pixel_snapshots_latest_valid_idx" ON "pixel_snapshots" USING btree ("landing_page_id","business_date","captured_at" DESC NULLS LAST,"id" DESC NULLS LAST) WHERE "pixel_snapshots"."status" = 'VALID';