-- One live membership per user: a double click or a repeated webhook cannot create two active rows.
-- Existing duplicates are closed first, keeping the most recently updated row.
UPDATE "subscriptions" s
SET "status" = 'inactive'
WHERE s."status" IN ('active', 'trialing', 'canceling')
  AND s."id" <> (
    SELECT s2."id"
    FROM "subscriptions" s2
    WHERE s2."user_id" = s."user_id"
      AND s2."status" IN ('active', 'trialing', 'canceling')
    ORDER BY s2."updated_at" DESC
    LIMIT 1
  );
--> statement-breakpoint
CREATE UNIQUE INDEX "subscriptions_one_active_idx" ON "subscriptions" USING btree ("user_id") WHERE "status" in ('active', 'trialing', 'canceling');
