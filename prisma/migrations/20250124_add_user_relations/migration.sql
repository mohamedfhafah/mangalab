-- Add foreign keys for User relations
ALTER TABLE "ProcessedPayment"
ADD CONSTRAINT "ProcessedPayment_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SecurityEvent"
ADD CONSTRAINT "SecurityEvent_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

-- Add index for SecurityEvent.userId
CREATE INDEX "SecurityEvent_userId_idx" ON "SecurityEvent"("userId");
