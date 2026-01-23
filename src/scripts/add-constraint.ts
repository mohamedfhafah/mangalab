
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
    console.log('🛡️ Applying security constraint: credits_min_value CHECK (credits >= -1)...');

    try {
        // Attempt to add the constraint. 
        // Uses raw SQL because Prisma schema doesn't support CHECK constraints.
        await prisma.$executeRaw`
      ALTER TABLE "User" 
      ADD CONSTRAINT credits_min_value 
      CHECK (credits >= -1);
    `;
        console.log('✅ Constraint successfully applied!');
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (message.includes('already exists')) {
            console.log('⚠️ Constraint already exists. Skipping.');
        } else if (message.includes('check constraint "credits_min_value" is violated')) {
            console.error('❌ FAILED: Existing data violates the constraint (users with < -1 credits).');
            console.error('   Please fix negative balances manually before applying constraint.');
        } else {
            console.error('❌ Error applying constraint:', error);
        }
    } finally {
        await prisma.$disconnect();
    }
}

main();
