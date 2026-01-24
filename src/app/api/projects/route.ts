import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/db/prisma';
import { z } from 'zod';
import { createLogger } from '@/lib/utils/logger';

const logger = createLogger('projects');
import { checkRateLimit } from '@/lib/security';

const CreateProjectSchema = z.object({
    name: z.string().min(1).max(100),
    colorize: z.boolean(),
    translate: z.boolean(),
    colorStyle: z.enum(['ANIME', 'REALISTIC', 'SOFT', 'CUSTOM']),
    targetLang: z.string().optional(),
    resolution: z.enum(['HD', 'HD_PLUS', 'FOUR_K']),
    aiModel: z.enum(['FLASH', 'PRO']).optional().default('FLASH'),
});

// Create a new project
export async function POST(request: NextRequest) {
    try {
        const session = await auth();

        if (!session?.user?.id) {
            return NextResponse.json(
                { error: 'Unauthorized' },
                { status: 401 }
            );
        }

        // Rate limiting based on plan
        const plan = session.user.plan || 'FREE';
        const tier = plan === 'PRO_PLUS' ? 'proPlus' : plan === 'PRO' ? 'pro' : 'authenticated';
        
        const { allowed, resetAt } = await checkRateLimit(`project:${session.user.id}`, tier);

        if (!allowed) {
            return NextResponse.json(
                { error: 'Rate limit exceeded. Please try again later.' },
                { status: 429, headers: { 'Retry-After': Math.ceil((resetAt.getTime() - Date.now()) / 1000).toString() } }
            );
        }

        const body = await request.json();
        const result = CreateProjectSchema.safeParse(body);

        if (!result.success) {
            return NextResponse.json(
                { error: 'Invalid project data', details: result.error.issues },
                { status: 400 }
            );
        }

        const { name, colorize, translate, colorStyle, targetLang, resolution, aiModel } = result.data;

        // Check user credits
        const user = await prisma.user.findUnique({
            where: { id: session.user.id },
            select: { credits: true, plan: true },
        });

        if (!user) {
            return NextResponse.json(
                { error: 'User not found' },
                { status: 404 }
            );
        }

        // Create the project with operation flags
        const project = await prisma.project.create({
            data: {
                name,
                userId: session.user.id,
                doColorize: colorize,
                doTranslate: translate,
                colorStyle,
                targetLang: targetLang ?? 'en',
                resolution,
                aiModel, // Now validated by schema
            },
        });

        return NextResponse.json({
            success: true,
            project: {
                id: project.id,
                name: project.name,
                status: project.status,
                createdAt: project.createdAt,
                colorize,
                translate,
            },
        });
    } catch (error) {
        logger.error('Project creation error', error);
        return NextResponse.json(
            { error: 'Failed to create project' },
            { status: 500 }
        );
    }
}

// Get user's projects
export async function GET() {
    try {
        const session = await auth();

        if (!session?.user?.id) {
            return NextResponse.json(
                { error: 'Unauthorized' },
                { status: 401 }
            );
        }

        const projects = await prisma.project.findMany({
            where: { userId: session.user.id },
            include: {
                _count: {
                    select: { pages: true },
                },
                pages: {
                    where: { pageNumber: 1 },
                    take: 1,
                    select: {
                        originalUrl: true,
                        colorizedUrl: true,
                        combinedUrl: true,
                    },
                },
            },
            orderBy: { createdAt: 'desc' },
        });

        return NextResponse.json({
            projects: projects.map((p: typeof projects[number]) => {
                const firstPage = p.pages[0];
                const firstPageUrl = firstPage
                    ? (firstPage.colorizedUrl || firstPage.combinedUrl || firstPage.originalUrl)
                    : null;

                return {
                    id: p.id,
                    name: p.name,
                    status: p.status,
                    doColorize: p.doColorize,
                    doTranslate: p.doTranslate,
                    resolution: p.resolution,
                    targetLang: p.targetLang,
                    pageCount: p._count.pages,
                    createdAt: p.createdAt,
                    updatedAt: p.updatedAt,
                    firstPageUrl,
                };
            }),
        });
    } catch (error) {
        logger.error('Get projects error', error);
        return NextResponse.json(
            { error: 'Failed to get projects' },
            { status: 500 }
        );
    }
}
