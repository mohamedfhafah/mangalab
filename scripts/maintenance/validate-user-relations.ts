import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
    console.log('🔎 Validating user relations for ProcessedPayment and SecurityEvent...');

    const [paymentOrphans] = await prisma.$queryRaw<Array<{ count: number }>>`
        SELECT COUNT(*)::int AS count
        FROM "ProcessedPayment" p
        LEFT JOIN "User" u ON p."userId" = u."id"
        WHERE u."id" IS NULL;
    `;

    const [securityOrphans] = await prisma.$queryRaw<Array<{ count: number }>>`
        SELECT COUNT(*)::int AS count
        FROM "SecurityEvent" s
        LEFT JOIN "User" u ON s."userId" = u."id"
        WHERE s."userId" IS NOT NULL
          AND u."id" IS NULL;
    `;

    const paymentCount = paymentOrphans?.count ?? 0;
    const securityCount = securityOrphans?.count ?? 0;

    if (paymentCount > 0 || securityCount > 0) {
        console.error('❌ Orphaned user references detected:');
        console.error(`   - ProcessedPayment orphans: ${paymentCount}`);
        console.error(`   - SecurityEvent orphans: ${securityCount}`);
        console.error('Fix these before applying the migration.');
        process.exitCode = 1;
    } else {
        console.log('✅ No orphaned user references detected.');
    }
}

main()
    .catch((error) => {
        console.error('❌ Validation failed:', error);
        process.exitCode = 1;
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
