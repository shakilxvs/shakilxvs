CREATE TABLE "client_logos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"logo" jsonb,
	"href" text DEFAULT '' NOT NULL,
	"visible" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "legacy_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"collection" text NOT NULL,
	"source_id" text NOT NULL,
	"data" jsonb NOT NULL,
	"mapped_to" text,
	"imported_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "testimonials" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"quote" text NOT NULL,
	"name" text NOT NULL,
	"role" text DEFAULT '' NOT NULL,
	"company" text DEFAULT '' NOT NULL,
	"country" text DEFAULT '' NOT NULL,
	"project" text DEFAULT '' NOT NULL,
	"rating" smallint,
	"verified" boolean DEFAULT false NOT NULL,
	"contact_email" text,
	"source" text NOT NULL,
	"featured" boolean DEFAULT false NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"status" "content_status" DEFAULT 'draft' NOT NULL,
	"given_at" timestamp with time zone,
	"published_at" timestamp with time zone,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "testimonials_rating_range" CHECK ("testimonials"."rating" is null or "testimonials"."rating" between 1 and 5)
);
--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "show_client_logos" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "client_logos_title" text DEFAULT 'Worked with' NOT NULL;--> statement-breakpoint
ALTER TABLE "client_logos" ADD CONSTRAINT "client_logos_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "auth"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "testimonials" ADD CONSTRAINT "testimonials_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "auth"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "client_logos_name_key" ON "client_logos" USING btree ("name");--> statement-breakpoint
CREATE INDEX "client_logos_visible_order_idx" ON "client_logos" USING btree ("visible","sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "legacy_records_source_key" ON "legacy_records" USING btree ("collection","source_id");--> statement-breakpoint
CREATE UNIQUE INDEX "testimonials_source_key" ON "testimonials" USING btree ("source");--> statement-breakpoint
CREATE INDEX "testimonials_status_order_idx" ON "testimonials" USING btree ("status","sort_order");