ALTER TABLE "calls" ADD COLUMN IF NOT EXISTS "opinion" text;--> statement-breakpoint
ALTER TABLE "calls" ADD COLUMN IF NOT EXISTS "risks" text;--> statement-breakpoint
ALTER TABLE "calls" ADD COLUMN IF NOT EXISTS "opportunities" text;