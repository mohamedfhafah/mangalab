
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
    console.log('🛡️ Applying credit integrity constraints (credits >= 0)...');

    const applyConstraint = async (name: string, sql: string, violationHint: string) => {
        try {
            await prisma.$executeRawUnsafe(sql);
            console.log(`✅ Constraint applied: ${name}`);
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            if (message.includes('already exists')) {
                console.log(`⚠️ Constraint already exists: ${name}. Skipping.`);
            } else if (message.includes('check constraint') && message.includes('is violated')) {
                console.error(`❌ FAILED: Existing data violates ${name} (${violationHint}).`);
                console.error('   Please fix negative balances before applying constraint.');
            } else {
                console.error(`❌ Error applying constraint ${name}:`, error);
            }
        }
    };

    try {
        await prisma.$executeRawUnsafe('ALTER TABLE \"User\" DROP CONSTRAINT IF EXISTS \"credits_min_value\";');

        await applyConstraint(
            'user_credits_non_negative',
            'ALTER TABLE \"User\" ADD CONSTRAINT \"user_credits_non_negative\" CHECK (\"credits\" >= 0);',
            'users with < 0 credits'
        );

        await applyConstraint(
            'processed_payment_credits_non_negative',
            'ALTER TABLE \"ProcessedPayment\" ADD CONSTRAINT \"processed_payment_credits_non_negative\" CHECK (\"creditsAdded\" >= 0);',
            'processed payments with < 0 creditsAdded'
        );

        await applyConstraint(
            'usage_log_credits_non_negative',
            'ALTER TABLE \"UsageLog\" ADD CONSTRAINT \"usage_log_credits_non_negative\" CHECK (\"credits\" >= 0);',
            'usage logs with < 0 credits'
        );
    } finally {
        await prisma.$disconnect();
    }
}

main();
