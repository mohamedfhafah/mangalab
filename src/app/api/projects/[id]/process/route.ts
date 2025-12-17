import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { colorizePage, translatePage, colorizeAndTranslatePage } from '@/lib/gemini';
import { getFileAsBase64, uploadFile } from '@/lib/storage';
import { ColorStyle, Resolution } from '@/types';

// Force dynamic to prevent caching processing results
export const dynamic = 'force-dynamic';
export const maxDuration = 300; // 5 minutes timeout for pro/hobby plans

export async function POST(
    request: NextRequest,
    params: { params: Promise<{ id: string }> }
) {
    try {
        const session = await auth();

        if (!session?.user?.id) {
            return NextResponse.json(
                { error: 'Unauthorized' },
                { status: 401 }
            );
        }

        const { id: projectId } = await params.params;

        // 1. Fetch Project & User Settings
        const project = await prisma.project.findUnique({
            where: { id: projectId },
            include: { user: true }
        });

        if (!project) {
            return NextResponse.json({ error: 'Project not found' }, { status: 404 });
        }

        if (project.userId !== session.user.id) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
        }

        // 2. Fetch Pending Pages
        const pagesToProcess = await prisma.page.findMany({
            where: {
                projectId,
                status: 'PENDING' // Only process pending pages
            },
            orderBy: { pageNumber: 'asc' }
        });

        if (pagesToProcess.length === 0) {
            return NextResponse.json({ message: 'No pending pages to process' });
        }

        // 3. Mark Project as Processing
        await prisma.project.update({
            where: { id: projectId },
            data: { status: 'PROCESSING' }
        });

        // 4. Process Pages (In parallel with concurrency limit recommended, but sequential for now to be safe)
        // Note: In production, this should ideally be offloaded to a queue (Inngest/bullmq)

        let successCount = 0;
        let failCount = 0;

        // We process asynchronously but wait for the loop to finish before returning
        // This might timeout on free Vercel plans (10s limit). 
        // For local dev it's fine.

        const processPromise = (async () => {
            for (const page of pagesToProcess) {
                try {
                    // Update status to analyzing
                    await prisma.page.update({
                        where: { id: page.id },
                        data: { status: 'PROCESSING' }
                    });

                    // Get Image Data
                    const base64Image = await getFileAsBase64(page.originalUrl);

                    let resultBase64 = '';

                    // AI Call
                    if (project.doColorize && project.doTranslate) {
                        resultBase64 = await colorizeAndTranslatePage(
                            base64Image,
                            project.colorStyle as ColorStyle,
                            undefined, // custom prompt not stored in Main project model in this version, simplified
                            project.targetLang,
                            project.resolution as Resolution
                        );
                    } else if (project.doColorize) {
                        resultBase64 = await colorizePage(
                            base64Image,
                            project.colorStyle as ColorStyle,
                            undefined,
                            project.resolution as Resolution
                        );
                    } else if (project.doTranslate) {
                        resultBase64 = await translatePage(
                            base64Image,
                            project.targetLang,
                            project.resolution as Resolution
                        );
                    } else {
                        throw new Error('No operation selected');
                    }

                    // Save Result
                    const buffer = Buffer.from(resultBase64, 'base64');
                    const filename = `processed-${page.pageNumber}-${Date.now()}.png`;

                    const uploadResult = await uploadFile(
                        buffer,
                        projectId,
                        filename,
                        'image/png'
                    );

                    // Update Page Record
                    await prisma.page.update({
                        where: { id: page.id },
                        data: {
                            status: 'COMPLETED',
                            colorizedUrl: project.doColorize ? uploadResult.url : null,
                            translatedUrl: project.doTranslate && !project.doColorize ? uploadResult.url : null,
                            combinedUrl: project.doColorize && project.doTranslate ? uploadResult.url : null,
                            processedAt: new Date(),
                        }
                    });

                    successCount++;

                    // Update project progress
                    await prisma.project.update({
                        where: { id: projectId },
                        data: { processedPages: { increment: 1 } }
                    });

                } catch (error: any) {
                    console.error(`Failed to process page ${page.id}:`, error);
                    failCount++;
                    await prisma.page.update({
                        where: { id: page.id },
                        data: {
                            status: 'FAILED',
                            errorMessage: error.message || 'Unknown error'
                        }
                    });
                }
            }

            // Final Project Status Update
            const finalStatus = failCount === pagesToProcess.length ? 'FAILED' : 'COMPLETED';
            await prisma.project.update({
                where: { id: projectId },
                data: { status: finalStatus }
            });

            // Deduct Credits (Simple: 1 credit per page)
            if (successCount > 0) {
                await prisma.usageLog.create({
                    data: {
                        userId: session.user.id,
                        ipAddress: 'system',
                        endpoint: 'process',
                        action: 'process_project',
                        credits: successCount,
                        success: true,
                    }
                });

                await prisma.user.update({
                    where: { id: session.user.id },
                    data: { credits: { decrement: successCount } }
                });
            }
        })();

        // Return immediately so the UI doesn't hang, but frontend polling sees 'PROCESSING' status
        // WAIT: Vercel functions kill the process when response is sent. 
        // We MUST await the process if we are not using a queue.
        await processPromise;

        return NextResponse.json({
            success: true,
            processed: successCount,
            failed: failCount
        });

    } catch (error) {
        console.error('Processing error:', error);
        return NextResponse.json(
            { error: 'Internal processing error' },
            { status: 500 }
        );
    }
}
