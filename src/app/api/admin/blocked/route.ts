import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api/guards';
import { prisma } from '@/lib/db/prisma';
import { createLogger } from '@/lib/utils/logger';

const logger = createLogger('admin-blocked');

// GET /api/admin/blocked - List blocked entities
export async function GET(request: NextRequest) {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }

        const { userId: adminId } = authResult;

        const user = await prisma.user.findUnique({
            where: { id: adminId },
            select: { isAdmin: true },
        });

        if (!user?.isAdmin) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        const searchParams = request.nextUrl.searchParams;
        const page = parseInt(searchParams.get('page') || '1');
        const limit = parseInt(searchParams.get('limit') || '20');
        const type = searchParams.get('type') as 'IP' | 'FINGERPRINT' | 'USER' | null;

        const where = type ? { type } : {};

        const [entities, total] = await Promise.all([
            prisma.blockedEntity.findMany({
                where,
                take: limit,
                skip: (page - 1) * limit,
                orderBy: { blockedAt: 'desc' },
            }),
            prisma.blockedEntity.count({ where }),
        ]);

        return NextResponse.json({
            entities,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
            },
        });
    } catch (error) {
        logger.error('List blocked entities error', error);
        return NextResponse.json(
            { error: 'Failed to fetch blocked entities' },
            { status: 500 }
        );
    }
}

// DELETE /api/admin/blocked - Unblock an entity
export async function DELETE(request: NextRequest) {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }

        const { userId: adminId } = authResult;

        const user = await prisma.user.findUnique({
            where: { id: adminId },
            select: { isAdmin: true },
        });

        if (!user?.isAdmin) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        const { id } = await request.json();

        if (!id) {
            return NextResponse.json({ error: 'Entity ID required' }, { status: 400 });
        }

        await prisma.blockedEntity.delete({
            where: { id },
        });

        return NextResponse.json({ success: true });
    } catch (error) {
        logger.error('Unblock entity error', error);
        return NextResponse.json(
            { error: 'Failed to unblock entity' },
            { status: 500 }
        );
    }
}
