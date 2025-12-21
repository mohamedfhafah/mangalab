
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
    console.log('🔍 Checking for users with illegal negative credits (< -1)...');

    const badUsers = await prisma.user.findMany({
        where: {
            credits: {
                lt: -1
            }
        },
        select: {
            id: true,
            email: true,
            name: true,
            credits: true
        }
    });

    if (badUsers.length > 0) {
        console.log(`⚠️ Found ${badUsers.length} users with invalid negative balance:`);
        badUsers.forEach(u => console.log(`   - ${u.email} (ID: ${u.id}): ${u.credits} credits`));
    } else {
        console.log('✅ No users found with illegal negative credits.');
    }

    await prisma.$disconnect();
}

main();
