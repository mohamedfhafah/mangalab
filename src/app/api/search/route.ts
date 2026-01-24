import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/db/prisma';

export async function GET(req: NextRequest) {
    const session = await auth();
    if (!session?.user?.id) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const query = req.nextUrl.searchParams.get('q')?.trim();
    if (!query || query.length < 2) {
        return NextResponse.json({ results: [] });
    }

    const userId = session.user.id;

    try {
        // Search projects
        const projects = await prisma.project.findMany({
            where: {
                userId,
                name: { contains: query, mode: 'insensitive' },
            },
            take: 5,
            orderBy: { updatedAt: 'desc' },
            select: {
                id: true,
                name: true,
                status: true,
                _count: { select: { pages: true } },
            },
        });

        // Search character library entries (user's saved characters)
        const characters = await prisma.characterLibraryEntry.findMany({
            where: {
                userId,
                OR: [
                    { name: { contains: query, mode: 'insensitive' } },
                    { description: { contains: query, mode: 'insensitive' } },
                ],
            },
            take: 5,
            orderBy: { updatedAt: 'desc' },
            select: {
                id: true,
                name: true,
                description: true,
                referenceImageUrl: true,
            },
        });

        const results = [
            ...projects.map((p) => ({
                type: 'project' as const,
                id: p.id,
                title: p.name,
                subtitle: `${p._count.pages} pages • ${p.status}`,
                href: `/projects/${p.id}`,
            })),
            ...characters.map((c) => ({
                type: 'character' as const,
                id: c.id,
                title: c.name,
                subtitle: c.description || undefined,
                image: c.referenceImageUrl || undefined,
                href: `/characters/${c.id}`,
            })),
        ];

        return NextResponse.json({ results });
    } catch (error) {
        console.error('[Search API Error]', error);
        return NextResponse.json({ error: 'Search failed' }, { status: 500 });
    }
}
