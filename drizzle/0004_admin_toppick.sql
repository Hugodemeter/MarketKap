CREATE TABLE "weekly_picks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"symbol" text NOT NULL,
	"name" text NOT NULL,
	"logo" text,
	"title" text NOT NULL,
	"entry_price" numeric(20, 6) NOT NULL,
	"currency" text NOT NULL,
	"picked_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "phone" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "premium_granted" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX "weekly_picks_at_idx" ON "weekly_picks" USING btree ("picked_at");