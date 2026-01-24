
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
    console.log('🔍 Checking for negative credits (< 0)...');

    const badUsers = await prisma.user.findMany({
        where: {
            credits: {
                lt: 0
            }
        },
        select: {
            id: true,
            email: true,
            name: true,
            credits: true
        }
    });

    const badPayments = await prisma.processedPayment.findMany({
        where: {
            creditsAdded: {
                lt: 0,
            },
        },
        select: {
            id: true,
            stripeSessionId: true,
            userId: true,
            creditsAdded: true,
        },
    });

    const badUsage = await prisma.usageLog.findMany({
        where: {
            credits: {
                lt: 0,
            },
        },
        select: {
            id: true,
            userId: true,
            action: true,
            credits: true,
        },
    });

    if (badUsers.length > 0 || badPayments.length > 0 || badUsage.length > 0) {
        console.log('⚠️ Found invalid negative credit records:');
        if (badUsers.length > 0) {
            console.log(`   - Users: ${badUsers.length}`);
            badUsers.forEach(u => console.log(`     - ${u.email} (ID: ${u.id}): ${u.credits} credits`));
        }
        if (badPayments.length > 0) {
            console.log(`   - Processed payments: ${badPayments.length}`);
            badPayments.forEach(p => console.log(`     - ${p.stripeSessionId} (User: ${p.userId}): ${p.creditsAdded} credits`));
        }
        if (badUsage.length > 0) {
            console.log(`   - Usage logs: ${badUsage.length}`);
            badUsage.forEach(u => console.log(`     - ${u.id} (User: ${u.userId ?? 'n/a'}): ${u.credits} credits`));
        }
        process.exitCode = 1;
    } else {
        console.log('✅ No negative credit records found.');
    }

    await prisma.$disconnect();
}

main();
