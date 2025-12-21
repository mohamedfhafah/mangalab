import { NextRequest, NextResponse, after } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { colorizePage, translatePage, colorizeAndTranslatePage } from '@/lib/gemini';
import { writeFile, readFile, mkdir } from 'fs/promises';
import { withRateLimit } from '@/lib/rate-limit';
import path from 'path';
import { ColorStyle } from '@prisma/client';
import { z } from 'zod';

// ============ ZOD SCHEMA: Input validation ============

const ProcessSchema = z.object({
    prompt: z.string().max(1000, 'Prompt too long').optional(),
    style: z.enum(['ANIME', 'REALISTIC', 'SOFT', 'CUSTOM']).optional(),
    resolution: z.enum(['HD', 'HD_PLUS', 'FOUR_K']).optional(),
    targetLang: z.string().min(2).max(5).optional(), // e.g., 'en', 'ja', 'zh-CN'
    actions: z.object({
        colorize: z.boolean().optional(),
        translate: z.boolean().optional(),
    }).optional(),
});

// ============ HELPER: Save processed image to disk ============

interface SaveImageResult {
    url: string;
    filepath: string;
}

/**
 * Saves a base64 image to disk and returns the URL path.
 * Eliminates repeated file handling logic across colorize/translate/combined flows.
 */
async function saveProcessedImage(
    base64Data: string,
    outputDir: string,
    projectId: string,
    pageNumber: number,
    type: 'colorized' | 'translated' | 'combined'
): Promise<SaveImageResult> {
    const paddedPageNum = pageNumber.toString().padStart(4, '0');
    const filename = `page-${paddedPageNum}-${type}-${Date.now()}.png`;
    const filepath = path.join(outputDir, filename);

    await writeFile(filepath, Buffer.from(base64Data, 'base64'));

    return {
        url: `/uploads/${projectId}/processed/${filename}`,
        filepath,
    };
}

// ============ MAIN: Process page endpoint ============

/**
 * Process a manga page with AI (colorize/translate).
 * 
 * PERFORMANCE: Uses Next.js after() to run AI processing in the background
 * after returning an immediate 202 Accepted response. This prevents Vercel
 * function timeouts for long-running AI operations (10-20s typical).
 */
export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ id: string; pageId: string }> }
) {
    // Rate limit: AI processing is expensive
    const rateLimitError = await withRateLimit('/api/process');
    if (rateLimitError) return rateLimitError;

    try {
        const session = await auth();

        if (!session?.user?.id) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const { id: projectId, pageId } = await params;

        // Validate input with Zod
        const body = await request.json();
        const parseResult = ProcessSchema.safeParse(body);
        if (!parseResult.success) {
            return NextResponse.json(
                {
                    error: 'Invalid input',
                    details: parseResult.error.issues.map(i => i.message)
                },
                { status: 400 }
            );
        }

        const { prompt, style, resolution, actions, targetLang } = parseResult.data;

        // Verify project and page
        const project = await prisma.project.findFirst({
            where: { id: projectId, userId: session.user.id },
        });

        if (!project) {
            return NextResponse.json({ error: 'Project not found' }, { status: 404 });
        }

        const page = await prisma.page.findUnique({
            where: { id: pageId },
        });

        if (!page) {
            return NextResponse.json({ error: 'Page not found' }, { status: 404 });
        }

        // Processing settings (override with body if provided)
        const currentStyle = (style as ColorStyle) || project.colorStyle;
        const currentResolution = resolution || project.resolution;
        const currentTargetLang = targetLang || project.targetLang;
        const customPrompt = prompt;

        // Determine actions
        const shouldColorize = actions?.colorize ?? Boolean((project as { colorize?: boolean }).colorize);
        const shouldTranslate = actions?.translate ?? Boolean((project as { translate?: boolean }).translate);

        // ============ CRITICAL: Credit Check & Deduction ============
        // Cost: 1 credit per page processed (regardless of colorize/translate/both)
        const CREDIT_COST = 1;

        // Fetch user with credit info
        const user = await prisma.user.findUnique({
            where: { id: session.user.id },
            select: { credits: true, isUnlimited: true, plan: true }
        });

        if (!user) {
            return NextResponse.json({ error: 'User not found' }, { status: 404 });
        }

        // Check if user has credits (unless unlimited)
        if (!user.isUnlimited && user.credits < CREDIT_COST) {
            return NextResponse.json(
                {
                    error: 'Insufficient credits',
                    required: CREDIT_COST,
                    available: user.credits,
                    message: 'Purchase more credits to continue processing'
                },
                { status: 402 } // Payment Required
            );
        }

        // Atomic credit deduction BEFORE processing starts
        // This prevents race conditions and ensures payment before work
        if (!user.isUnlimited) {
            const deductResult = await prisma.user.updateMany({
                where: {
                    id: session.user.id,
                    credits: { gte: CREDIT_COST } // Re-check balance atomically
                },
                data: {
                    credits: { decrement: CREDIT_COST }
                }
            });

            // If no rows updated, user ran out of credits (race condition)
            if (deductResult.count === 0) {
                return NextResponse.json(
                    { error: 'Insufficient credits - please try again' },
                    { status: 402 }
                );
            }

            console.log(`💰 Deducted ${CREDIT_COST} credit from user ${session.user.id} for page ${pageId}`);
        }

        // Set status to processing immediately
        await prisma.page.update({
            where: { id: pageId },
            data: { status: 'PROCESSING', errorMessage: null },
        });

        // Prepare source URL (Smart Layering)
        let sourceUrl = page.originalUrl;
        if (shouldTranslate && !shouldColorize && page.colorizedUrl) {
            sourceUrl = page.colorizedUrl;
        } else if (shouldColorize && !shouldTranslate && page.translatedUrl) {
            sourceUrl = page.translatedUrl;
        }

        // Queue background processing - runs after response is sent
        after(async () => {
            try {
                const outputDir = path.join(process.cwd(), 'public', 'uploads', projectId, 'processed');
                await mkdir(outputDir, { recursive: true });

                const imagePath = path.join(process.cwd(), 'public', sourceUrl);
                const imageBuffer = await readFile(imagePath);
                const base64Image = imageBuffer.toString('base64');

                let colorizedUrl = page.colorizedUrl;
                let translatedUrl = page.translatedUrl;
                let combinedUrl = page.combinedUrl;

                // Process based on action type
                if (shouldColorize && shouldTranslate) {
                    // Combined: colorize + translate in one call
                    const resultBase64 = await colorizeAndTranslatePage(
                        base64Image, currentStyle, customPrompt, currentTargetLang, currentResolution
                    );
                    const saved = await saveProcessedImage(resultBase64, outputDir, projectId, page.pageNumber, 'combined');
                    combinedUrl = saved.url;

                } else if (shouldColorize) {
                    // Colorize only (or layering on top of existing translation)
                    const resultBase64 = await colorizePage(
                        base64Image, currentStyle, customPrompt, currentResolution
                    );
                    const isLayering = !!page.translatedUrl;
                    const saved = await saveProcessedImage(
                        resultBase64, outputDir, projectId, page.pageNumber, isLayering ? 'combined' : 'colorized'
                    );
                    if (isLayering) { combinedUrl = saved.url; } else { colorizedUrl = saved.url; }

                } else if (shouldTranslate) {
                    // Translate only (or layering on top of existing colorization)
                    const resultBase64 = await translatePage(
                        base64Image, currentTargetLang, currentResolution
                    );
                    const isLayering = !!page.colorizedUrl;
                    const saved = await saveProcessedImage(
                        resultBase64, outputDir, projectId, page.pageNumber, isLayering ? 'combined' : 'translated'
                    );
                    if (isLayering) { combinedUrl = saved.url; } else { translatedUrl = saved.url; }
                }

                // Mark as completed
                await prisma.page.update({
                    where: { id: pageId },
                    data: {
                        status: 'COMPLETED',
                        colorizedUrl: colorizedUrl || null,
                        translatedUrl: translatedUrl || null,
                        combinedUrl: combinedUrl || null,
                        processedAt: new Date(),
                    },
                });

                console.log(`✅ Background processing completed for page ${pageId}`);

            } catch (error: unknown) {
                const errorMessage = error instanceof Error ? error.message : String(error);
                console.error(`❌ Background processing failed for page ${pageId}:`, errorMessage);

                await prisma.page.update({
                    where: { id: pageId },
                    data: { status: 'FAILED', errorMessage },
                });
            }
        });

        // Return immediately with 202 Accepted
        return NextResponse.json(
            { success: true, message: 'Processing started', pageId },
            { status: 202 }
        );

    } catch (error) {
        console.error('Process endpoint error:', error);
        return NextResponse.json({ error: 'Failed to start processing' }, { status: 500 });
    }
}
