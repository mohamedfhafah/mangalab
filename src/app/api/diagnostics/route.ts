import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { analyzePage } from '@/lib/ai/analysis';
import { colorizePage } from '@/lib/ai/gemini';
import { withRateLimit } from '@/lib/security/rate-limit';
import { createLogger } from '@/lib/utils/logger';
import { prisma } from '@/lib/db/prisma';
import path from 'path';
import { promises as fs } from 'fs';

const logger = createLogger('diagnostics');

export async function POST(req: NextRequest) {
    const rateLimitError = await withRateLimit('/api/diagnostics');
    if (rateLimitError) return rateLimitError;

    try {
        const session = await auth();
        if (!session?.user?.id) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const user = await prisma.user.findUnique({
            where: { id: session.user.id },
            select: { isAdmin: true },
        });

        if (!user?.isAdmin) {
            return NextResponse.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
        }

        const body = await req.json().catch(() => ({}));
        const runAnalyze = body?.runAnalyze !== false;
        const runColorize = body?.runColorize !== false;

        const filePath = path.join(process.cwd(), 'public', 'images', 'showcase', 'manga-before.png');
        const buffer = await fs.readFile(filePath);
        const base64 = buffer.toString('base64');

        let analysisResult = null;
        let analyzeMs: number | null = null;
        if (runAnalyze) {
            const start = Date.now();
            analysisResult = await analyzePage(base64);
            analyzeMs = Date.now() - start;
        }

        let colorizedImage: string | null = null;
        let colorizeMs: number | null = null;
        if (runColorize) {
            const start = Date.now();
            const colorizedBase64 = await colorizePage(base64, 'ANIME', undefined, 'HD', 'FLASH', true);
            colorizeMs = Date.now() - start;
            colorizedImage = `data:image/png;base64,${colorizedBase64}`;
        }

        return NextResponse.json({
            success: true,
            analysis: analysisResult,
            colorizedImage,
            timings: { analyzeMs, colorizeMs },
        });
    } catch (error) {
        const message = error instanceof Error ? error.message : 'Diagnostics failed';
        logger.error('Diagnostics error', error);
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
