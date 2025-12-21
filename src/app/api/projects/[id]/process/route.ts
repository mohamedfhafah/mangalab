import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { colorizePage, translatePage, colorizeAndTranslatePage } from '@/lib/gemini';
import { getFileAsBase64, uploadFile } from '@/lib/storage';
import { ColorStyle, Resolution } from '@/types';
import { notifyProcessingStatus, checkAndNotifyCredits, pushToSSE } from '@/lib/notifications';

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

        // Helper to calculate credits per page based on settings
        const getCreditsPerPage = (resolution: string, aiModel?: string): number => {
            if (resolution === 'FOUR_K') return 5;
            if (resolution === 'HD_PLUS') return 3;
            if (resolution === 'HD' && aiModel === 'PRO') return 2; // HD Pro
            return 1; // HD Flash (default)
        };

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

        // STEP 0: PRE-FLIGHT CREDIT CHECK (Vital Security Fix)
        // Calculate estimated cost
        const creditsPerPage = getCreditsPerPage(project.resolution, project.aiModel || undefined);
        const estimatedCost = pagesToProcess.length * creditsPerPage;
        const userCredits = project.user.credits;

        // Check availability (isUnlimited flag in DB)
        // If unlimited, we bypass credit check. Otherwise, enforce strict balance.
        const isUnlimited = project.user.isUnlimited; // Typed as boolean from Prisma

        if (!isUnlimited && userCredits < estimatedCost) {
            console.warn(`⛔ blocked processing: User ${session.user.id} has ${userCredits} credits, needs ${estimatedCost}`);
            return NextResponse.json({
                error: 'Insufficient credits',
                required: estimatedCost,
                available: userCredits,
                shortfall: estimatedCost - userCredits
            }, { status: 402 }); // 402 Payment Required
        }

        // 3. Mark Project as Processing
        await prisma.project.update({
            where: { id: projectId },
            data: { status: 'PROCESSING' }
        });

        // 4. Determine concurrency based on resolution (model tier)
        // Pro+ models (HD+/4K) use gemini-3-pro with 10 concurrent requests
        // Standard models (HD) use gemini-2.5-flash with 15 concurrent requests
        const isPro = project.resolution === 'HD_PLUS' || project.resolution === 'FOUR_K';
        const CONCURRENCY = isPro ? 10 : 15;

        console.log(`🚀 Processing ${pagesToProcess.length} pages with concurrency ${CONCURRENCY} (${isPro ? 'Pro+' : 'Standard'})`);

        let successCount = 0;
        let failCount = 0;
        const MAX_RETRIES = 3;
        const RETRY_DELAY_BASE = 5000; // 5 seconds base delay

        // Helper function to classify if an error is retryable
        const isRetryableError = (errorMessage: string): boolean => {
            const retryablePatterns = [
                'rate limit', 'quota', 'resource_exhausted', '429', '503',
                'timeout', 'connection', 'network', 'unavailable',
                'internal error', 'temporarily', 'overloaded', 'try again',
                'deadline exceeded', 'socket hang up', 'econnreset', 'econnrefused',
                '500', '502', '504'
            ];
            const lowerMsg = errorMessage.toLowerCase();
            return retryablePatterns.some(pattern => lowerMsg.includes(pattern));
        };

        // Helper function to add jitter to delay
        const addJitter = (delay: number): number => {
            const jitter = delay * 0.3 * (Math.random() * 2 - 1);
            return Math.max(1000, delay + jitter);
        };

        // Helper function to process a single page with retry logic
        const processPageWithRetry = async (
            page: typeof pagesToProcess[0],
            retryCount: number = 0
        ): Promise<{ success: boolean; pageId: string; error?: string; retries: number }> => {
            try {
                // Update status to processing
                await prisma.page.update({
                    where: { id: page.id },
                    data: {
                        status: 'PROCESSING',
                        errorMessage: retryCount > 0 ? `Retry attempt ${retryCount}/${MAX_RETRIES}` : null
                    }
                });

                // Get Image Data
                const base64Image = await getFileAsBase64(page.originalUrl);

                let resultBase64 = '';

                // AI Call
                if (project.doColorize && project.doTranslate) {
                    resultBase64 = await colorizeAndTranslatePage(
                        base64Image,
                        project.colorStyle as ColorStyle,
                        undefined,
                        project.targetLang,
                        project.resolution as Resolution,
                        project.aiModel as 'FLASH' | 'PRO' | undefined
                    );
                } else if (project.doColorize) {
                    resultBase64 = await colorizePage(
                        base64Image,
                        project.colorStyle as ColorStyle,
                        undefined,
                        project.resolution as Resolution,
                        project.aiModel as 'FLASH' | 'PRO' | undefined
                    );
                } else if (project.doTranslate) {
                    resultBase64 = await translatePage(
                        base64Image,
                        project.targetLang,
                        project.resolution as Resolution,
                        project.aiModel as 'FLASH' | 'PRO' | undefined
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

                // Update Page Record - Success!
                await prisma.page.update({
                    where: { id: page.id },
                    data: {
                        status: 'COMPLETED',
                        colorizedUrl: project.doColorize ? uploadResult.url : null,
                        translatedUrl: project.doTranslate && !project.doColorize ? uploadResult.url : null,
                        combinedUrl: project.doColorize && project.doTranslate ? uploadResult.url : null,
                        processedAt: new Date(),
                        errorMessage: null, // Clear any previous error
                    }
                });

                // Update project progress atomically
                await prisma.project.update({
                    where: { id: projectId },
                    data: { processedPages: { increment: 1 } }
                });

                if (retryCount > 0) {
                    console.log(`✅ Page ${page.pageNumber} succeeded on retry ${retryCount}`);
                }

                return { success: true, pageId: page.id, retries: retryCount };
            } catch (error: unknown) {
                const errorMsg = error instanceof Error ? error.message : String(error);
                console.error(`❌ Failed to process page ${page.pageNumber}:`, errorMsg);

                // Check if we should retry
                if (retryCount < MAX_RETRIES && isRetryableError(errorMsg)) {
                    const delay = addJitter(RETRY_DELAY_BASE * Math.pow(2, retryCount));
                    console.log(`🔄 Auto-retrying page ${page.pageNumber} in ${(delay / 1000).toFixed(1)}s (attempt ${retryCount + 1}/${MAX_RETRIES})`);

                    // Mark as retrying for UI feedback
                    await prisma.page.update({
                        where: { id: page.id },
                        data: {
                            status: 'PROCESSING',
                            errorMessage: `Auto-retrying (${retryCount + 1}/${MAX_RETRIES})...`
                        }
                    });

                    // Wait before retry
                    await new Promise(resolve => setTimeout(resolve, delay));

                    // Recursively retry
                    return processPageWithRetry(page, retryCount + 1);
                }

                // Max retries reached or permanent error - mark as failed
                await prisma.page.update({
                    where: { id: page.id },
                    data: {
                        status: 'FAILED',
                        errorMessage: retryCount > 0
                            ? `Failed after ${retryCount} retries: ${errorMsg}`
                            : errorMsg
                    }
                });

                return { success: false, pageId: page.id, error: errorMsg, retries: retryCount };
            }
        };

        // Parallel batch processor with concurrency limit and auto-retry
        const processBatch = async (pages: typeof pagesToProcess, concurrency: number) => {
            const results: { success: boolean; pageId: string; error?: string; retries: number }[] = [];

            for (let i = 0; i < pages.length; i += concurrency) {
                const batch = pages.slice(i, i + concurrency);
                console.log(`📦 Processing batch ${Math.floor(i / concurrency) + 1}/${Math.ceil(pages.length / concurrency)} (${batch.length} pages)`);

                const batchResults = await Promise.allSettled(
                    batch.map(page => processPageWithRetry(page, 0))
                );

                for (const result of batchResults) {
                    if (result.status === 'fulfilled') {
                        results.push(result.value);
                        if (result.value.success) successCount++;
                        else failCount++;
                    } else {
                        failCount++;
                        results.push({ success: false, pageId: 'unknown', error: result.reason?.message, retries: 0 });
                    }
                }
            }

            return results;
        };

        // Process all pages in parallel batches with auto-retry
        const results = await processBatch(pagesToProcess, CONCURRENCY);

        // Log retry statistics
        const totalRetries = results.reduce((sum, r) => sum + r.retries, 0);
        if (totalRetries > 0) {
            console.log(`📊 Processing complete. Total retries: ${totalRetries}`);
        }

        // Final Project Status Update
        const finalStatus = failCount === pagesToProcess.length ? 'FAILED' : 'COMPLETED';
        await prisma.project.update({
            where: { id: projectId },
            data: { status: finalStatus }
        });

        // Deduct Credits (Resolution + Model based: HD Flash=1, HD Pro=2, HD+=3, 4K=5)
        if (successCount > 0) {
            // Calculate credits based on resolution and AI model
            let creditsPerPage = 1;
            if (project.resolution === 'FOUR_K') {
                creditsPerPage = 5;
            } else if (project.resolution === 'HD_PLUS') {
                creditsPerPage = 3;
            } else if (project.resolution === 'HD' && project.aiModel === 'PRO') {
                creditsPerPage = 2; // HD Pro
            } else {
                creditsPerPage = 1; // HD Flash
            }
            const totalCredits = successCount * creditsPerPage;

            await prisma.usageLog.create({
                data: {
                    userId: session.user.id,
                    ipAddress: 'system',
                    endpoint: 'process',
                    action: 'process_project',
                    credits: totalCredits,
                    success: true,
                }
            });

            // Only deduct credits if NOT unlimited
            if (!project.user.isUnlimited) {
                await prisma.user.update({
                    where: { id: session.user.id },
                    data: { credits: { decrement: totalCredits } }
                });
            } else {
                console.log(`♾️ Unlimited user ${session.user.id}: 0 credits deducted for ${totalCredits} value work`);
            }

            // Get updated user credits for notification check
            const updatedUser = await prisma.user.findUnique({
                where: { id: session.user.id },
                select: { credits: true, isUnlimited: true }
            });

            // Check and send credit alerts (only for limited users)
            if (updatedUser && !updatedUser.isUnlimited) {
                const creditNotification = await checkAndNotifyCredits(
                    session.user.id,
                    updatedUser.credits,
                    totalCredits
                );
                if (creditNotification) {
                    pushToSSE(session.user.id, creditNotification);
                }
            }
        }

        // Send processing completion notification (non-blocking)
        try {
            const processingStatus = failCount === 0 ? 'completed' : (successCount > 0 ? 'completed' : 'failed');
            console.log(`📢 Sending ${processingStatus} notification for project ${project.name}`);
            const notification = await notifyProcessingStatus(
                session.user.id,
                processingStatus,
                project.id,
                project.name,
                successCount,
                failCount > 0 ? `${failCount} pages failed to process` : undefined
            );
            if (notification) {
                pushToSSE(session.user.id, notification);
                console.log(`✅ Notification sent successfully`);
            }
        } catch (notificationError) {
            console.error('❌ Failed to send notification:', notificationError);
            // Don't throw - notification failure shouldn't affect processing result
        }

        return NextResponse.json({
            success: true,
            processed: successCount,
            failed: failCount,
            totalRetries
        });

    } catch (error) {
        console.error('Processing error:', error);
        return NextResponse.json(
            { error: 'Internal processing error' },
            { status: 500 }
        );
    }
}
