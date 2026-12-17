DO $$ BEGIN CREATE TYPE "public"."trade_side" AS ENUM('buy', 'sell'); EXCEPTION WHEN duplicate_object THEN null; END $$;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "live_trades" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"author_id" uuid,
	"symbol" text NOT NULL,
	"name" text NOT NULL,
	"side" "trade_side" NOT NULL,
	"quantity" numeric(20, 8) NOT NULL,
	"price" numeric(20, 6) NOT NULL,
	"currency" text NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "live_seen_at" timestamp with time zone;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "live_trades" ADD CONSTRAINT "live_trades_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN null; END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "live_trades_created_idx" ON "live_trades" USING btree ("created_at");
