import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/db/prisma';
import { isAllowedFileType, generateUniqueFilename, uploadFile } from '@/lib/storage';
import { FILE_LIMITS, PLAN_FEATURES } from '@/types';
import { withRateLimit } from '@/lib/security/rate-limit';
import { createLogger } from '@/lib/utils/logger';

const logger = createLogger('upload');

/**
 * Sanitize path component to prevent path traversal attacks.
 * Only allows alphanumeric characters, hyphens, and underscores.
 */
function sanitizePathComponent(input: string): string {
    // Remove any path separators and dangerous characters
    // Only allow alphanumeric, hyphens, underscores
    return input.replace(/[^a-zA-Z0-9_-]/g, '');
}

/**
 * Validate that projectId is a valid CUID-like string
 */
function isValidProjectId(id: string): boolean {
    // CUID format: lowercase alphanumeric, typically 25 chars
    return /^[a-z0-9]{20,30}$/i.test(id);
}

export async function POST(request: NextRequest) {
    // Rate limit: Uploads consume disk/blob storage, limit abuse
    const rateLimitError = await withRateLimit('/api/upload');
    if (rateLimitError) return rateLimitError;

    try {
        const session = await auth();

        if (!session?.user?.id) {
            return NextResponse.json(
                { error: 'Unauthorized' },
                { status: 401 }
            );
        }

        const formData = await request.formData();
        const file = formData.get('file') as File | null;
        const projectId = formData.get('projectId') as string | null;

        if (!file) {
            return NextResponse.json(
                { error: 'No file provided' },
                { status: 400 }
            );
        }

        // ============ SECURITY: Validate and sanitize projectId ============
        let sanitizedProjectId = 'temp';
        if (projectId) {
            // Check for path traversal attempts
            if (projectId.includes('..') || projectId.includes('/') || projectId.includes('\\')) {
                logger.warn(`Path traversal attempt detected: ${projectId}`);
                return NextResponse.json(
                    { error: 'Invalid project ID' },
                    { status: 400 }
                );
            }

            // Validate projectId format (should be a valid CUID)
            if (!isValidProjectId(projectId)) {
                return NextResponse.json(
                    { error: 'Invalid project ID format' },
                    { status: 400 }
                );
            }

            // Additional sanitization as defense-in-depth
            sanitizedProjectId = sanitizePathComponent(projectId);
        }

        // Validate file type
        if (!isAllowedFileType(file)) {
            return NextResponse.json(
                { error: 'Invalid file type. Allowed: PDF, PNG, JPG, WebP' },
                { status: 400 }
            );
        }

        // Get user plan limits
        const user = await prisma.user.findUnique({
            where: { id: session.user.id },
            select: { plan: true },
        });

        const plan = user?.plan || 'FREE';
        const maxSize = PLAN_FEATURES[plan as keyof typeof PLAN_FEATURES]?.maxUploadSize || FILE_LIMITS.maxFileSize;

        // Validate file size
        if (file.size > maxSize) {
            const maxMB = Math.round(maxSize / (1024 * 1024));
            return NextResponse.json(
                { error: `File too large. Maximum size: ${maxMB}MB` },
                { status: 400 }
            );
        }

        // Generate unique filename
        const filename = generateUniqueFilename(file.name);
        const folder = `uploads/${sanitizedProjectId}`; // Use sanitized ID

        // Upload using storage abstraction (supports Vercel Blob + local fallback)
        const result = await uploadFile(file, folder, filename, file.type);

        return NextResponse.json({
            success: true,
            file: {
                url: result.url,
                pathname: result.pathname,
                filename: file.name,
                size: file.size,
                type: file.type,
            },
        });
    } catch (error) {
        logger.error('Upload error', error);
        return NextResponse.json(
            { error: 'Failed to upload file' },
            { status: 500 }
        );
    }
}

