import { prisma } from '../src/lib/prisma';
import bcrypt from 'bcryptjs';

async function createAdminUser() {
    const email = 'admin@mangalab.dev';
    const password = 'Admin123!';
    const hashedPassword = await bcrypt.hash(password, 12);

    const admin = await prisma.user.upsert({
        where: { email },
        update: {
            plan: 'PRO_PLUS',
            credits: -1, // -1 = unlimited
        },
        create: {
            name: 'Admin',
            email,
            password: hashedPassword,
            plan: 'PRO_PLUS',
            credits: -1, // -1 = unlimited
        },
    });

    console.log('✅ Admin user created/updated:');
    console.log(`   Email: ${email}`);
    console.log(`   Password: ${password}`);
    console.log(`   Plan: PRO_PLUS`);
    console.log(`   Credits: Unlimited`);

    return admin;
}

createAdminUser()
    .catch(console.error)
    .finally(() => prisma.$disconnect());
