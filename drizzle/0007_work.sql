-- Hand edit (keep when regenerating): the composite category FK only clears category_id, as in XVSTask.
CREATE TYPE "work"."member_permission" AS ENUM('read', 'write');--> statement-breakpoint
CREATE TYPE "work"."task_priority" AS ENUM('low', 'normal', 'high', 'urgent');--> statement-breakpoint
CREATE TYPE "work"."task_status" AS ENUM('todo', 'in_progress', 'done');--> statement-breakpoint
CREATE TABLE "work"."activity_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_id" uuid,
	"actor_username" text NOT NULL,
	"actor_display_name" text NOT NULL,
	"event_type" text NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" text,
	"business_id" uuid,
	"title" text NOT NULL,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "work"."business_members" (
	"user_id" uuid NOT NULL,
	"business_id" uuid NOT NULL,
	"permission" "work"."member_permission" DEFAULT 'read' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "business_members_user_id_business_id_pk" PRIMARY KEY("user_id","business_id")
);
--> statement-breakpoint
CREATE TABLE "work"."businesses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"website_url" text,
	"notification_emails" text[] DEFAULT '{}'::text[] NOT NULL,
	"email_notifications" boolean DEFAULT false NOT NULL,
	"created_by" uuid,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "work_businesses_name_len" CHECK (char_length(btrim("work"."businesses"."name")) between 1 and 60)
);
--> statement-breakpoint
CREATE TABLE "work"."categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" uuid NOT NULL,
	"name" text NOT NULL,
	"icon" text DEFAULT 'tag' NOT NULL,
	"color" text DEFAULT '#668575' NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "work_categories_id_business_uq" UNIQUE("id","business_id"),
	CONSTRAINT "work_categories_name_len" CHECK (char_length(btrim("work"."categories"."name")) between 1 and 40)
);
--> statement-breakpoint
CREATE TABLE "work"."legacy_user_map" (
	"legacy_user_id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"legacy_username" text NOT NULL,
	"legacy_role" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "work"."legacy_whatsapp_log" (
	"id" bigint PRIMARY KEY NOT NULL,
	"row" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "work"."members" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"legacy_username" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "work"."reminder_runs" (
	"run_key" text PRIMARY KEY NOT NULL,
	"local_date" date NOT NULL,
	"days_before" integer NOT NULL,
	"recipient_email" text NOT NULL,
	"status" text NOT NULL,
	"task_count" integer DEFAULT 0 NOT NULL,
	"email_payload" jsonb,
	"provider_id" text,
	"error_message" text,
	"sent_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "work"."task_assignees" (
	"task_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"assigned_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "task_assignees_task_id_user_id_pk" PRIMARY KEY("task_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "work"."task_attachments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"task_id" uuid NOT NULL,
	"cloudinary_asset_id" text NOT NULL,
	"cloudinary_public_id" text NOT NULL,
	"resource_type" text NOT NULL,
	"delivery_type" text DEFAULT 'authenticated' NOT NULL,
	"format" text,
	"version" bigint,
	"file_name" text NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" bigint NOT NULL,
	"uploaded_by" uuid,
	"uploaded_by_username" text DEFAULT 'unknown' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "task_attachments_cloudinary_asset_id_unique" UNIQUE("cloudinary_asset_id"),
	CONSTRAINT "work_attachments_resource" CHECK ("work"."task_attachments"."resource_type" in ('image','raw')),
	CONSTRAINT "work_attachments_size" CHECK ("work"."task_attachments"."size_bytes" > 0 and "work"."task_attachments"."size_bytes" <= 10485760)
);
--> statement-breakpoint
CREATE TABLE "work"."task_comments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"task_id" uuid NOT NULL,
	"author_id" uuid,
	"author_name" text NOT NULL,
	"body" text NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "work_comments_body_len" CHECK (char_length("work"."task_comments"."body") between 1 and 5000)
);
--> statement-breakpoint
CREATE TABLE "work"."tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" uuid NOT NULL,
	"category_id" uuid,
	"title" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"status" "work"."task_status" DEFAULT 'todo' NOT NULL,
	"priority" "work"."task_priority" DEFAULT 'normal' NOT NULL,
	"created_date" date NOT NULL,
	"start_date" date,
	"deadline" date,
	"completed_at" timestamp with time zone,
	"completion_note" text,
	"delayed_notified_at" timestamp with time zone,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "work_tasks_dates" CHECK ("work"."tasks"."start_date" is null or "work"."tasks"."deadline" is null or "work"."tasks"."deadline" >= "work"."tasks"."start_date"),
	CONSTRAINT "work_tasks_title_len" CHECK (char_length(btrim("work"."tasks"."title")) between 1 and 200),
	CONSTRAINT "work_tasks_notes_len" CHECK (char_length("work"."tasks"."notes") <= 5000)
);
--> statement-breakpoint
ALTER TABLE "work"."activity_log" ADD CONSTRAINT "activity_log_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "auth"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work"."business_members" ADD CONSTRAINT "business_members_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "auth"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work"."business_members" ADD CONSTRAINT "business_members_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "work"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work"."businesses" ADD CONSTRAINT "businesses_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "auth"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work"."categories" ADD CONSTRAINT "categories_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "work"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work"."legacy_user_map" ADD CONSTRAINT "legacy_user_map_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "auth"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work"."members" ADD CONSTRAINT "members_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "auth"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work"."task_assignees" ADD CONSTRAINT "task_assignees_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "work"."tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work"."task_assignees" ADD CONSTRAINT "task_assignees_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "auth"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work"."task_assignees" ADD CONSTRAINT "task_assignees_assigned_by_user_id_fk" FOREIGN KEY ("assigned_by") REFERENCES "auth"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work"."task_attachments" ADD CONSTRAINT "task_attachments_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "work"."tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work"."task_attachments" ADD CONSTRAINT "task_attachments_uploaded_by_user_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "auth"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work"."task_comments" ADD CONSTRAINT "task_comments_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "work"."tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work"."task_comments" ADD CONSTRAINT "task_comments_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "auth"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work"."tasks" ADD CONSTRAINT "tasks_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "work"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work"."tasks" ADD CONSTRAINT "tasks_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "auth"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work"."tasks" ADD CONSTRAINT "work_tasks_category_fk" FOREIGN KEY ("category_id","business_id") REFERENCES "work"."categories"("id","business_id") ON DELETE SET NULL ("category_id") ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "work_activity_created_idx" ON "work"."activity_log" USING btree ("created_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "work_activity_business_idx" ON "work"."activity_log" USING btree ("business_id");--> statement-breakpoint
CREATE INDEX "work_members_business_idx" ON "work"."business_members" USING btree ("business_id");--> statement-breakpoint
CREATE UNIQUE INDEX "work_businesses_name_uq" ON "work"."businesses" USING btree (lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "work_categories_business_name_uq" ON "work"."categories" USING btree ("business_id",lower("name"));--> statement-breakpoint
CREATE INDEX "work_categories_business_idx" ON "work"."categories" USING btree ("business_id");--> statement-breakpoint
CREATE INDEX "work_assignees_user_idx" ON "work"."task_assignees" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "work_attachments_task_idx" ON "work"."task_attachments" USING btree ("task_id","created_at");--> statement-breakpoint
CREATE INDEX "work_attachments_public_id_idx" ON "work"."task_attachments" USING btree ("cloudinary_public_id");--> statement-breakpoint
CREATE INDEX "work_comments_task_idx" ON "work"."task_comments" USING btree ("task_id","created_at");--> statement-breakpoint
CREATE INDEX "work_tasks_business_idx" ON "work"."tasks" USING btree ("business_id");--> statement-breakpoint
CREATE INDEX "work_tasks_category_idx" ON "work"."tasks" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "work_tasks_deadline_idx" ON "work"."tasks" USING btree ("deadline");--> statement-breakpoint
CREATE INDEX "work_tasks_status_idx" ON "work"."tasks" USING btree ("status");--> statement-breakpoint
CREATE INDEX "work_tasks_created_date_idx" ON "work"."tasks" USING btree ("created_date");--> statement-breakpoint
CREATE INDEX "work_tasks_updated_idx" ON "work"."tasks" USING btree ("updated_at" DESC NULLS LAST);