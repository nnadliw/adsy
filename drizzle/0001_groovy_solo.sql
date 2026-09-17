CREATE TYPE "public"."entity_status" AS ENUM('ACTIVE', 'INACTIVE');--> statement-breakpoint
CREATE TABLE "ad_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"status" "entity_status" DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "attribution_mappings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"meta_campaign_id" uuid NOT NULL,
	"signature_fields" jsonb NOT NULL,
	"raw_signature" jsonb NOT NULL,
	"normalized_signature" jsonb NOT NULL,
	"signature_hash" text NOT NULL,
	"normalization_version" integer DEFAULT 1 NOT NULL,
	"utm_campaign_case_insensitive" boolean DEFAULT false NOT NULL,
	"status" "entity_status" DEFAULT 'ACTIVE' NOT NULL,
	"created_by" text,
	"updated_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "attribution_mappings_signature_fields_non_empty" CHECK (jsonb_array_length("attribution_mappings"."signature_fields") > 0)
);
--> statement-breakpoint
CREATE TABLE "landing_pages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"status" "entity_status" DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "meta_campaigns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ad_account_id" uuid NOT NULL,
	"landing_page_id" uuid NOT NULL,
	"name" text NOT NULL,
	"status" "entity_status" DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "attribution_mappings" ADD CONSTRAINT "attribution_mappings_meta_campaign_id_meta_campaigns_id_fk" FOREIGN KEY ("meta_campaign_id") REFERENCES "public"."meta_campaigns"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attribution_mappings" ADD CONSTRAINT "attribution_mappings_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attribution_mappings" ADD CONSTRAINT "attribution_mappings_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meta_campaigns" ADD CONSTRAINT "meta_campaigns_ad_account_id_ad_accounts_id_fk" FOREIGN KEY ("ad_account_id") REFERENCES "public"."ad_accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meta_campaigns" ADD CONSTRAINT "meta_campaigns_landing_page_id_landing_pages_id_fk" FOREIGN KEY ("landing_page_id") REFERENCES "public"."landing_pages"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ad_accounts_name_unique" ON "ad_accounts" USING btree (lower("name"));--> statement-breakpoint
CREATE INDEX "ad_accounts_status_idx" ON "ad_accounts" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "attribution_mappings_active_signature_unique" ON "attribution_mappings" USING btree ("signature_hash") WHERE "attribution_mappings"."status" = 'ACTIVE';--> statement-breakpoint
CREATE INDEX "attribution_mappings_campaign_status_idx" ON "attribution_mappings" USING btree ("meta_campaign_id","status");--> statement-breakpoint
CREATE INDEX "attribution_mappings_signature_hash_idx" ON "attribution_mappings" USING btree ("signature_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "landing_pages_name_unique" ON "landing_pages" USING btree (lower("name"));--> statement-breakpoint
CREATE INDEX "landing_pages_status_idx" ON "landing_pages" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "meta_campaigns_account_name_unique" ON "meta_campaigns" USING btree ("ad_account_id",lower("name"));--> statement-breakpoint
CREATE INDEX "meta_campaigns_ad_account_idx" ON "meta_campaigns" USING btree ("ad_account_id");--> statement-breakpoint
CREATE INDEX "meta_campaigns_landing_page_idx" ON "meta_campaigns" USING btree ("landing_page_id");--> statement-breakpoint
CREATE INDEX "meta_campaigns_status_idx" ON "meta_campaigns" USING btree ("status");