import { NextRequest, NextResponse } from 'next/server';
import { put } from '@vercel/blob';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { isAllowedFileType, generateUniqueFilename } from '@/lib/storage';
import { FILE_LIMITS, PLAN_FEATURES } from '@/types';

export async function POST(request: NextRequest) {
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
        const pathname = `uploads/${session.user.id}/${projectId || 'temp'}/${filename}`;

        // Upload to Vercel Blob
        const blob = await put(pathname, file, {
            access: 'public',
            addRandomSuffix: false,
        });

        return NextResponse.json({
            success: true,
            file: {
                url: blob.url,
                pathname: blob.pathname,
                filename: file.name,
                size: file.size,
                type: file.type,
            },
        });
    } catch (error) {
        console.error('Upload error:', error);
        return NextResponse.json(
            { error: 'Failed to upload file' },
            { status: 500 }
        );
    }
}


