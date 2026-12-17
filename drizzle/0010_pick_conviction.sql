ALTER TABLE "calls" ADD COLUMN "conviction" text;--> statement-breakpoint
ALTER TABLE "calls" ADD COLUMN "verdict" text;--> statement-breakpoint
ALTER TABLE "calls" ADD COLUMN "sources" jsonb;--> statement-breakpoint
ALTER TABLE "calls" ADD COLUMN "ai_at" timestamp with time zone;