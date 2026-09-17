CREATE TYPE "public"."import_batch_status" AS ENUM('PENDING_REVIEW', 'CONFIRMED', 'ABORTED');--> statement-breakpoint
CREATE TYPE "public"."website_transaction_status" AS ENUM('SUCCESS', 'WAITING');--> statement-breakpoint
CREATE TABLE "import_batches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"landing_page_id" uuid NOT NULL,
	"file_name" text NOT NULL,
	"storage_key" text NOT NULL,
	"file_timestamp" timestamp with time zone,
	"uploaded_by" text NOT NULL,
	"status" "import_batch_status" DEFAULT 'PENDING_REVIEW' NOT NULL,
	"total_rows" integer DEFAULT 0 NOT NULL,
	"valid_count" integer DEFAULT 0 NOT NULL,
	"rejected_count" integer DEFAULT 0 NOT NULL,
	"inserted_count" integer DEFAULT 0 NOT NULL,
	"updated_count" integer DEFAULT 0 NOT NULL,
	"unchanged_count" integer DEFAULT 0 NOT NULL,
	"stale_count" integer DEFAULT 0 NOT NULL,
	"conflict_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "website_transaction_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"website_transaction_id" uuid NOT NULL,
	"import_batch_id" uuid NOT NULL,
	"transaction_date" timestamp with time zone NOT NULL,
	"status" "website_transaction_status" NOT NULL,
	"raw_payment_status" text NOT NULL,
	"revenue" bigint NOT NULL,
	"raw_utm_source" text,
	"raw_utm_medium" text,
	"raw_utm_campaign" text,
	"raw_utm_term" text,
	"raw_utm_content" text,
	"raw_utm_id" text,
	"source_program" text,
	"source_row_number" integer NOT NULL,
	"source_export_timestamp" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "website_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"invoice_id" text NOT NULL,
	"transaction_date" timestamp with time zone NOT NULL,
	"status" "website_transaction_status" NOT NULL,
	"raw_payment_status" text NOT NULL,
	"revenue" bigint NOT NULL,
	"raw_utm_source" text,
	"raw_utm_medium" text,
	"raw_utm_campaign" text,
	"raw_utm_term" text,
	"raw_utm_content" text,
	"raw_utm_id" text,
	"source_program" text,
	"source_row_number" integer NOT NULL,
	"source_export_timestamp" timestamp with time zone NOT NULL,
	"import_batch_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "import_batches" ADD CONSTRAINT "import_batches_landing_page_id_landing_pages_id_fk" FOREIGN KEY ("landing_page_id") REFERENCES "public"."landing_pages"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_batches" ADD CONSTRAINT "import_batches_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "website_transaction_versions" ADD CONSTRAINT "website_transaction_versions_website_transaction_id_website_transactions_id_fk" FOREIGN KEY ("website_transaction_id") REFERENCES "public"."website_transactions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "website_transaction_versions" ADD CONSTRAINT "website_transaction_versions_import_batch_id_import_batches_id_fk" FOREIGN KEY ("import_batch_id") REFERENCES "public"."import_batches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "website_transactions" ADD CONSTRAINT "website_transactions_import_batch_id_import_batches_id_fk" FOREIGN KEY ("import_batch_id") REFERENCES "public"."import_batches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "import_batches_landing_page_idx" ON "import_batches" USING btree ("landing_page_id");--> statement-breakpoint
CREATE INDEX "import_batches_status_idx" ON "import_batches" USING btree ("status");--> statement-breakpoint
CREATE INDEX "import_batches_uploaded_by_idx" ON "import_batches" USING btree ("uploaded_by");--> statement-breakpoint
CREATE INDEX "website_transaction_versions_tx_idx" ON "website_transaction_versions" USING btree ("website_transaction_id");--> statement-breakpoint
CREATE INDEX "website_transaction_versions_batch_idx" ON "website_transaction_versions" USING btree ("import_batch_id");--> statement-breakpoint
CREATE INDEX "website_transaction_versions_created_at_idx" ON "website_transaction_versions" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "website_transactions_invoice_id_unique" ON "website_transactions" USING btree ("invoice_id");--> statement-breakpoint
CREATE INDEX "website_transactions_status_idx" ON "website_transactions" USING btree ("status");--> statement-breakpoint
CREATE INDEX "website_transactions_import_batch_idx" ON "website_transactions" USING btree ("import_batch_id");--> statement-breakpoint
CREATE INDEX "website_transactions_transaction_date_idx" ON "website_transactions" USING btree ("transaction_date");