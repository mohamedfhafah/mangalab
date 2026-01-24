-- Credit integrity constraints
ALTER TABLE "User" DROP CONSTRAINT IF EXISTS "credits_min_value";

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'user_credits_non_negative'
    ) THEN
        ALTER TABLE "User"
        ADD CONSTRAINT "user_credits_non_negative" CHECK ("credits" >= 0);
    END IF;
END$$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'processed_payment_credits_non_negative'
    ) THEN
        ALTER TABLE "ProcessedPayment"
        ADD CONSTRAINT "processed_payment_credits_non_negative" CHECK ("creditsAdded" >= 0);
    END IF;
END$$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'usage_log_credits_non_negative'
    ) THEN
        ALTER TABLE "UsageLog"
        ADD CONSTRAINT "usage_log_credits_non_negative" CHECK ("credits" >= 0);
    END IF;
END$$;
