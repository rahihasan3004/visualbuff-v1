ALTER TABLE "users" ALTER COLUMN "voice_provider" SET DEFAULT 'elevenlabs';--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "email_verified" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "verification_token" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "verification_token_expires_at" timestamp with time zone;--> statement-breakpoint
-- Accounts that already exist keep working: only new sign-ups wait for a code.
UPDATE "users" SET "email_verified" = true;