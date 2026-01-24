import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { analyzePage } from '@/lib/ai/analysis';
import { withRateLimit } from '@/lib/security/rate-limit';
import { z } from 'zod';
import { createLogger } from '@/lib/utils/logger';

const logger = createLogger('analyze');

// Zod schema for analyze request
const AnalyzeSchema = z.object({
    imageBase64: z
        .string()
        .min(100, 'Image data too small to be valid')
        .max(10 * 1024 * 1024, 'Image data too large (max 10MB)') // ~7.5MB actual image
        .refine(
            (val) => /^[A-Za-z0-9+/=]+$/.test(val) || /^data:image\/[a-z]+;base64,/.test(val),
            'Invalid base64 format'
        ),
});

export async function POST(request: NextRequest) {
    // Rate limit: Analysis uses Gemini API, expensive operation
    const rateLimitError = await withRateLimit('/api/analyze');
    if (rateLimitError) return rateLimitError;

    try {
        const session = await auth();

        if (!session?.user?.id) {
            return NextResponse.json(
                { error: 'Unauthorized' },
                { status: 401 }
            );
        }

        const body = await request.json();

        // Validate input with Zod
        const parseResult = AnalyzeSchema.safeParse(body);
        if (!parseResult.success) {
            return NextResponse.json(
                {
                    error: 'Invalid input',
                    details: parseResult.error.issues.map(i => i.message)
                },
                { status: 400 }
            );
        }

        const { imageBase64 } = parseResult.data;

        // Strip data URL prefix if present
        const base64Data = imageBase64.replace(/^data:image\/[a-z]+;base64,/, '');

        // Analyze the page using Gemini Vision
        const analysis = await analyzePage(base64Data);

        return NextResponse.json({
            success: true,
            analysis,
        });
    } catch (error) {
        logger.error('Analysis error', error);
        return NextResponse.json(
            { error: 'Failed to analyze page' },
            { status: 500 }
        );
    }
}
