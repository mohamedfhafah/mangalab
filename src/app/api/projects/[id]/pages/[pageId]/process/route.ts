import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { colorizePage, translatePage, colorizeAndTranslatePage } from '@/lib/gemini';
import { writeFile, readFile, mkdir } from 'fs/promises';
import path from 'path';
import { ColorStyle } from '@prisma/client';

export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ id: string; pageId: string }> }
) {
    try {
        const session = await auth();

        if (!session?.user?.id) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const { id: projectId, pageId } = await params;
        const body = await request.json();
        const { prompt, style, resolution, actions, targetLang } = body;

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
        const customPrompt = prompt; // For Magic Fix

        // Determine actions (override project defaults with specific request actions)
        const shouldColorize = actions?.colorize ?? (project as any).doColorize;
        const shouldTranslate = actions?.translate ?? (project as any).doTranslate;

        // Set status to processing
        await prisma.page.update({
            where: { id: pageId },
            data: { status: 'PROCESSING', errorMessage: null },
        });

        // Background processing (but we await it here for single page interactive feedback)
        // Or should we return immediately? For single page, user usually waits. Let's await.

        const outputDir = path.join(process.cwd(), 'public', 'uploads', projectId, 'processed');
        await mkdir(outputDir, { recursive: true });

        // Logic to determine source image (Smart Layering)
        let sourceUrl = page.originalUrl;

        // If doing Translate ONLY, and we have a Colorized version -> Use Colorized as source
        if (shouldTranslate && !shouldColorize && page.colorizedUrl) {
            sourceUrl = page.colorizedUrl;
        }
        // If doing Colorize ONLY, and we have a Translated version -> Use Translated as source
        else if (shouldColorize && !shouldTranslate && page.translatedUrl) {
            sourceUrl = page.translatedUrl;
        }

        const imagePath = path.join(process.cwd(), 'public', sourceUrl);
        const imageBuffer = await readFile(imagePath);
        const base64Image = imageBuffer.toString('base64');

        let colorizedUrl = page.colorizedUrl;
        let translatedUrl = page.translatedUrl;
        let combinedUrl = page.combinedUrl;
        let finalStatus = 'COMPLETED';
        let errorMessage = null;

        try {
            if (shouldColorize && shouldTranslate) {
                // Combined
                const resultBase64 = await colorizeAndTranslatePage(
                    base64Image,
                    currentStyle,
                    customPrompt,
                    currentTargetLang,
                    currentResolution
                );
                const filename = `page-${page.pageNumber.toString().padStart(4, '0')}-combined-${Date.now()}.png`;
                const filepath = path.join(outputDir, filename);
                await writeFile(filepath, Buffer.from(resultBase64, 'base64'));
                combinedUrl = `/uploads/${projectId}/processed/${filename}`;

            } else if (shouldColorize) {
                // Colorize Only
                const resultBase64 = await colorizePage(
                    base64Image,
                    currentStyle,
                    customPrompt,
                    currentResolution
                );
                const isLayering = !!page.translatedUrl; // Layering on top of translation
                const filename = `page-${page.pageNumber.toString().padStart(4, '0')}-${isLayering ? 'combined' : 'colorized'}-${Date.now()}.png`;
                const filepath = path.join(outputDir, filename);
                await writeFile(filepath, Buffer.from(resultBase64, 'base64'));
                if (isLayering) {
                    combinedUrl = `/uploads/${projectId}/processed/${filename}`;
                } else {
                    colorizedUrl = `/uploads/${projectId}/processed/${filename}`;
                }

            } else if (shouldTranslate) {
                // Translate Only
                const resultBase64 = await translatePage(
                    base64Image,
                    currentTargetLang,
                    currentResolution
                );
                const isLayering = !!page.colorizedUrl; // Layering on top of colorization
                const filename = `page-${page.pageNumber.toString().padStart(4, '0')}-${isLayering ? 'combined' : 'translated'}-${Date.now()}.png`;
                const filepath = path.join(outputDir, filename);
                await writeFile(filepath, Buffer.from(resultBase64, 'base64'));
                if (isLayering) {
                    combinedUrl = `/uploads/${projectId}/processed/${filename}`;
                } else {
                    translatedUrl = `/uploads/${projectId}/processed/${filename}`;
                }
            }

            // Update page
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

        } catch (error: any) {
            console.error('Regenerate error:', error);
            finalStatus = 'FAILED';
            errorMessage = error.message;

            await prisma.page.update({
                where: { id: pageId },
                data: { status: 'FAILED', errorMessage },
            });
            throw error; // Re-throw to catch block
        }

        return NextResponse.json({ success: true });

    } catch (error) {
        console.error('Regenerate endpoint error:', error);
        return NextResponse.json({ error: 'Failed to regenerate page' }, { status: 500 });
    }
}
