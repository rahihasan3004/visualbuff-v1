ALTER TABLE "plans" ADD COLUMN "interval_months" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "plans" ADD COLUMN "style_limit" integer;--> statement-breakpoint
ALTER TABLE "plans" ADD COLUMN "effect_limit" integer;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "picked_styles" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "picked_effects" jsonb DEFAULT '[]'::jsonb NOT NULL;