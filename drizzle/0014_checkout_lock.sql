-- A short lock on a checkout: a double click cannot open (and pay) two Whop checkouts.
ALTER TABLE "users" ADD COLUMN "checkout_locked_until" timestamp with time zone;
