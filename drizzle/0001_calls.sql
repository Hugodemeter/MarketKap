CREATE TYPE "public"."call_status" AS ENUM('open', 'closed');--> statement-breakpoint
CREATE TABLE "calls" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"author_id" uuid NOT NULL,
	"symbol" text NOT NULL,
	"name" text NOT NULL,
	"title" text NOT NULL,
	"thesis" text NOT NULL,
	"entry_price" numeric(20, 6) NOT NULL,
	"target_price" numeric(20, 6),
	"currency" text NOT NULL,
	"horizon" text,
	"status" "call_status" DEFAULT 'open' NOT NULL,
	"exit_price" numeric(20, 6),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "calls" ADD CONSTRAINT "calls_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "calls_created_idx" ON "calls" USING btree ("created_at");