
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
    console.log('🔧 Repairing negative credit balances...');

    // Find users with negative credits (excluding -1 if we were still using it, but we are resetting all negatives now as per plan)
    // The plan is to reset ALL negative balances to 0 to be clean for the CHECK >= 0 constraint.

    const result = await prisma.user.updateMany({
        where: {
            credits: {
                lt: 0
            }
        },
        data: {
            credits: 0
        }
    });

    console.log(`✅ Reset ${result.count} users with negative credits to 0.`);

    await prisma.$disconnect();
}

main();
