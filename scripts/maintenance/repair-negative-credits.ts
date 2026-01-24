
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
    console.log('🔧 Repairing negative credit balances...');

    const userResult = await prisma.user.updateMany({
        where: {
            credits: {
                lt: 0,
            },
        },
        data: {
            credits: 0,
        },
    });

    const paymentResult = await prisma.processedPayment.updateMany({
        where: {
            creditsAdded: {
                lt: 0,
            },
        },
        data: {
            creditsAdded: 0,
        },
    });

    const usageResult = await prisma.usageLog.updateMany({
        where: {
            credits: {
                lt: 0,
            },
        },
        data: {
            credits: 0,
        },
    });

    console.log(`✅ Reset ${userResult.count} users with negative credits to 0.`);
    console.log(`✅ Reset ${paymentResult.count} processed payments with negative credits to 0.`);
    console.log(`✅ Reset ${usageResult.count} usage logs with negative credits to 0.`);

    await prisma.$disconnect();
}

main();
