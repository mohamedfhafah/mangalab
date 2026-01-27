import { NextRequest, NextResponse, after } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { z } from 'zod';
import { createLogger } from '@/lib/utils/logger';
import { requireSession } from '@/lib/api/guards';
import { isResolutionAllowedForPlan } from '@/lib/processing/resolution';
import { isSeriesBootstrapEnabled, queueSeriesBootstrapJob, runSeriesBootstrapJob } from '@/lib/characters/series-bootstrap';

const logger = createLogger('projects');
import { checkRateLimit } from '@/lib/security';

const CreateProjectSchema = z.object({
    name: z.string().min(1).max(100),
    colorize: z.boolean(),
    translate: z.boolean(),
    colorStyle: z.enum(['ANIME', 'REALISTIC', 'SOFT', 'CUSTOM']),
    customStylePrompt: z.string().max(1000).optional(),
    targetLang: z.string().trim().min(2).max(40).optional(),
    resolution: z.enum(['HD', 'HD_PLUS', 'FOUR_K']),
    aiModel: z.enum(['FLASH', 'PRO']).optional().default('FLASH'),
    seriesId: z.string().cuid().optional(),
    seriesName: z.string().trim().min(1).max(100).optional(),
    importCharacters: z.boolean().optional(),
});

// Create a new project
export async function POST(request: NextRequest) {
    try {
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }
        const { session, userId } = authResult;

        // Rate limiting based on plan
        const plan = session.user.plan || 'FREE';
        const tier = plan === 'PRO_PLUS' ? 'proPlus' : plan === 'PRO' ? 'pro' : 'authenticated';
        
        const { allowed, resetAt } = await checkRateLimit(`project:${userId}`, tier);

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

        const {
            name,
            colorize,
            translate,
            colorStyle,
            customStylePrompt,
            targetLang,
            resolution,
            aiModel,
            seriesId,
            seriesName,
            importCharacters,
        } = result.data;
        const normalizedTargetLang = targetLang?.trim();
        const normalizedCustomStylePrompt = customStylePrompt?.trim();
        const normalizedSeriesName = seriesName?.trim();

        // Check user credits
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { credits: true, plan: true },
        });

        if (!user) {
            return NextResponse.json(
                { error: 'User not found' },
                { status: 404 }
            );
        }

        const userPlan = user.plan || plan;
        const normalizedAiModel = resolution === 'HD' ? aiModel : 'PRO';

        if (colorStyle === 'CUSTOM' && userPlan !== 'PRO_PLUS') {
            return NextResponse.json(
                { error: 'Custom style requires Pro+ plan' },
                { status: 403 }
            );
        }

        if (normalizedCustomStylePrompt && userPlan !== 'PRO_PLUS') {
            return NextResponse.json(
                { error: 'Custom style prompt requires Pro+ plan' },
                { status: 403 }
            );
        }

        if (!isResolutionAllowedForPlan(userPlan, resolution, normalizedAiModel)) {
            return NextResponse.json(
                { error: 'Selected resolution/model is not available for your plan' },
                { status: 403 }
            );
        }

        let resolvedSeriesId: string | null = null;

        if (seriesId) {
            const series = await prisma.series.findFirst({
                where: { id: seriesId, userId },
                select: { id: true },
            });
            if (!series) {
                return NextResponse.json(
                    { error: 'Series not found' },
                    { status: 404 }
                );
            }
            resolvedSeriesId = series.id;
        } else {
            const fallbackName = normalizedSeriesName || name.trim();
            const existingSeries = await prisma.series.findFirst({
                where: {
                    userId,
                    name: { equals: fallbackName, mode: 'insensitive' },
                },
                select: { id: true },
            });

            if (existingSeries) {
                resolvedSeriesId = existingSeries.id;
            } else if (fallbackName) {
                const createdSeries = await prisma.series.create({
                    data: { userId, name: fallbackName },
                    select: { id: true },
                });
                resolvedSeriesId = createdSeries.id;
            }
        }

        // Create the project with operation flags
        const project = await prisma.project.create({
            data: {
                name,
                userId,
                seriesId: resolvedSeriesId,
                doColorize: colorize,
                doTranslate: translate,
                colorStyle,
                targetLang: normalizedTargetLang || 'en',
                resolution,
                aiModel: normalizedAiModel,
                customStylePrompt: normalizedCustomStylePrompt || null,
            },
        });

        let importedCharacters = 0;
        if (resolvedSeriesId && importCharacters) {
            const sourceProject = await prisma.project.findFirst({
                where: {
                    userId,
                    seriesId: resolvedSeriesId,
                    id: { not: project.id },
                },
                orderBy: { updatedAt: 'desc' },
                include: { characterProfiles: true },
            });

            if (sourceProject?.characterProfiles?.length) {
                const data = sourceProject.characterProfiles.map(profile => ({
                    projectId: project.id,
                    name: profile.name,
                    description: profile.description,
                    aliases: profile.aliases,
                    hairColor: profile.hairColor,
                    eyeColor: profile.eyeColor,
                    skinTone: profile.skinTone,
                    outfits: profile.outfits,
                    features: profile.features,
                    referenceImageUrl: profile.referenceImageUrl,
                    sources: profile.sources,
                    colorMeta: profile.colorMeta,
                }));

                const created = await prisma.characterProfile.createMany({
                    data,
                    skipDuplicates: true,
                });
                importedCharacters = created.count;
            }
        }

        if (resolvedSeriesId && isSeriesBootstrapEnabled()) {
            const job = await queueSeriesBootstrapJob({
                seriesId: resolvedSeriesId,
                projectId: project.id,
            });
            if (job) {
                after(() => runSeriesBootstrapJob(job.id));
            }
        }

        return NextResponse.json({
            success: true,
            project: {
                id: project.id,
                name: project.name,
                status: project.status,
                createdAt: project.createdAt,
                colorize,
                translate,
                seriesId: resolvedSeriesId,
                importedCharacters,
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
        const authResult = await requireSession();
        if ('response' in authResult) {
            return authResult.response;
        }
        const { userId } = authResult;

        const projects = await prisma.project.findMany({
            where: { userId },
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
