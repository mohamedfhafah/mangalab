import 'server-only';
import { put, del, list } from '@vercel/blob';
import { auth } from '@/lib/auth';
import { FILE_LIMITS, PLAN_FEATURES } from '@/config';
import { mkdir, writeFile, readFile, unlink, readdir } from 'fs/promises';
import path from 'path';
import { createLogger } from '@/lib/utils/logger';

export interface UploadResult {
    url: string;
    pathname: string;
    size: number;
    uploadedAt: Date;
}

// Check if Vercel Blob is configured
const HAS_BLOB_TOKEN = !!process.env.BLOB_READ_WRITE_TOKEN;
const logger = createLogger('storage');
const UPLOADS_URL_PREFIX = '/uploads/';
const PATH_SEGMENT_REGEX = /[^a-zA-Z0-9_-]/g;

const sanitizePathComponent = (value: string): string =>
    value.replace(PATH_SEGMENT_REGEX, '');

const sanitizePath = (value: string): string =>
    value
        .split(/[\\/]+/)
        .map(segment => sanitizePathComponent(segment))
        .filter(Boolean)
        .join('/');

function getLocalUploadRoot(): string {
    const root = process.env.LOCAL_UPLOAD_ROOT;
    if (!root) {
        throw new Error('LOCAL_UPLOAD_ROOT is not configured. Set it to "public/uploads" to use local storage.');
    }
    return root;
}

function toLocalUploadPath(relativePath: string): string {
    return path.join(getLocalUploadRoot(), relativePath);
}

function toLocalUploadPathFromUrl(url: string): string {
    const relativePath = url.replace(/^\/uploads\//, '');
    return toLocalUploadPath(relativePath);
}

/**
 * Allowed MIME types for upload
 */
const ALLOWED_MIME_TYPES = [
    'image/png',
    'image/jpeg',
    'image/jpg',
    'image/webp',
    'image/gif',
    'application/pdf',
];

/**
 * Allowed file extensions
 */
const ALLOWED_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'pdf'];

/**
 * Validate file type by extension and MIME type
 */
function validateFileType(filename: string, contentType?: string): void {
    const ext = filename.split('.').pop()?.toLowerCase() || '';

    if (!ALLOWED_EXTENSIONS.includes(ext)) {
        throw new Error(`File type not allowed. Allowed types: ${ALLOWED_EXTENSIONS.join(', ')}`);
    }

    if (contentType && !ALLOWED_MIME_TYPES.includes(contentType)) {
        throw new Error(`MIME type not allowed: ${contentType}`);
    }
}

/**
 * Upload a file to storage (Vercel Blob or Local)
 */
export async function uploadFile(
    file: File | Blob | Buffer,
    folder: string,
    filename: string,
    contentType?: string
): Promise<UploadResult> {
    const session = await auth();
    if (!session?.user?.id) {
        throw new Error('Unauthorized');
    }

    // Validate file type
    validateFileType(filename, contentType);

    // Convert Buffer to Blob if needed/possible, or just handle size check
    let size = 0;
    if (file instanceof Blob) size = file.size;
    else if (file instanceof Buffer) size = file.length;

    // Validate file size
    const plan = session.user.plan || 'FREE';
    const maxSize = PLAN_FEATURES[plan as keyof typeof PLAN_FEATURES]?.maxUploadSize || FILE_LIMITS?.maxFileSize || 50 * 1024 * 1024;

    if (size > maxSize) {
        throw new Error(`File too large. Maximum size: ${formatFileSize(maxSize)}`);
    }

    // Create unique path
    const timestamp = Date.now();
    const safeUserId = sanitizePathComponent(session.user.id);
    const safeFolder = sanitizePath(folder);
    const pathname = [safeUserId, safeFolder, `${timestamp}-${filename}`]
        .filter(Boolean)
        .join('/');

    if (HAS_BLOB_TOKEN) {
        // Upload to Vercel Blob
        const blob = await put(pathname, file, {
            access: 'public',
            addRandomSuffix: false,
            contentType,
        });

        return {
            url: blob.url,
            pathname: blob.pathname,
            size: size,
            uploadedAt: new Date(),
        };
    } else {
        // Fallback to local storage (LOCAL_UPLOAD_ROOT)
        const uploadDir = toLocalUploadPath(pathname);
        const dir = path.dirname(uploadDir);
        await mkdir(dir, { recursive: true });

        // Convert to buffer if it's a File/Blob
        let buffer: Buffer;
        if (Buffer.isBuffer(file)) {
            buffer = file;
        } else if (file instanceof Blob) {
            const arrayBuffer = await file.arrayBuffer();
            buffer = Buffer.from(arrayBuffer);
        } else {
            // Should not happen with current types but safety check
            throw new Error("Invalid file type");
        }

        await writeFile(uploadDir, buffer);

        // URL is relative to uploads prefix
        const url = `${UPLOADS_URL_PREFIX}${pathname}`;

        return {
            url,
            pathname,
            size: size,
            uploadedAt: new Date(),
        };
    }
}

export async function uploadFileForUser(
    userId: string,
    file: File | Blob | Buffer,
    folder: string,
    filename: string,
    contentType?: string,
    options?: { plan?: string }
): Promise<UploadResult> {
    if (!userId) {
        throw new Error('User ID required');
    }

    validateFileType(filename, contentType);

    let size = 0;
    if (file instanceof Blob) size = file.size;
    else if (file instanceof Buffer) size = file.length;

    const plan = options?.plan || 'FREE';
    const maxSize = PLAN_FEATURES[plan as keyof typeof PLAN_FEATURES]?.maxUploadSize || FILE_LIMITS?.maxFileSize || 50 * 1024 * 1024;
    if (size > maxSize) {
        throw new Error(`File too large. Maximum size: ${formatFileSize(maxSize)}`);
    }

    const timestamp = Date.now();
    const safeUserId = sanitizePathComponent(userId);
    const safeFolder = sanitizePath(folder);
    const pathname = [safeUserId, safeFolder, `${timestamp}-${filename}`]
        .filter(Boolean)
        .join('/');

    if (HAS_BLOB_TOKEN) {
        const blob = await put(pathname, file, {
            access: 'public',
            addRandomSuffix: false,
            contentType,
        });

        return {
            url: blob.url,
            pathname: blob.pathname,
            size: size,
            uploadedAt: new Date(),
        };
    }

    const uploadDir = toLocalUploadPath(pathname);
    const dir = path.dirname(uploadDir);
    await mkdir(dir, { recursive: true });

    let buffer: Buffer;
    if (Buffer.isBuffer(file)) {
        buffer = file;
    } else if (file instanceof Blob) {
        const arrayBuffer = await file.arrayBuffer();
        buffer = Buffer.from(arrayBuffer);
    } else {
        throw new Error('Invalid file type');
    }

    await writeFile(uploadDir, buffer);

    return {
        url: `${UPLOADS_URL_PREFIX}${pathname}`,
        pathname,
        size,
        uploadedAt: new Date(),
    };
}

/**
 * Delete a file from storage
 */
export async function deleteFile(url: string): Promise<void> {
    if (url.startsWith('http') && HAS_BLOB_TOKEN) {
        await del(url);
    } else if (url.startsWith(UPLOADS_URL_PREFIX)) {
        // Delete local file
        try {
            const filepath = toLocalUploadPathFromUrl(url);
            await unlink(filepath);
        } catch (e) {
            logger.error('Failed to delete local file', e);
        }
    }
}

/**
 * List files in a folder
 */
export async function listFiles(folder: string, userId: string) {
    const prefix = `${userId}/${folder}/`;

    if (HAS_BLOB_TOKEN) {
        const { blobs } = await list({ prefix });
        return blobs;
    } else {
        // Local implementation using fs.readdir
        try {
            const localDir = toLocalUploadPath(prefix);
            const files = await readdir(localDir, { withFileTypes: true });

            // Return array matching Vercel Blob signature
            return files
                .filter(file => file.isFile())
                .map(file => ({
                    pathname: `${prefix}${file.name}`,
                    url: `${UPLOADS_URL_PREFIX}${prefix}${file.name}`,
                    size: 0, // Would need stat for actual size
                    uploadedAt: new Date(),
                }));
        } catch {
            // Directory doesn't exist or is inaccessible
            return [];
        }
    }
}

/**
 * Get file content as Base64 string (for Gemini API)
 */
export async function getFileAsBase64(url: string): Promise<string> {
    // If it's a remote URL (Vercel Blob)
    if (url.startsWith('http://') || url.startsWith('https://')) {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`Failed to fetch file: ${url}`);
        const arrayBuffer = await response.arrayBuffer();
        return Buffer.from(arrayBuffer).toString('base64');
    }

    // If it's a local path (/uploads/...)
    if (url.startsWith(UPLOADS_URL_PREFIX)) {
        const filepath = toLocalUploadPathFromUrl(url);
        const buffer = await readFile(filepath);
        return buffer.toString('base64');
    }

    throw new Error(`Unsupported file URL format: ${url}`);
}

/**
 * Get file content as Buffer
 */
export async function getFileBuffer(url: string): Promise<Buffer> {
    if (url.startsWith('http://') || url.startsWith('https://')) {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`Failed to fetch file: ${url}`);
        const arrayBuffer = await response.arrayBuffer();
        return Buffer.from(arrayBuffer);
    }

    if (url.startsWith(UPLOADS_URL_PREFIX)) {
        const filepath = toLocalUploadPathFromUrl(url);
        return readFile(filepath);
    }

    throw new Error(`Unsupported file URL format: ${url}`);
}

/**
 * Format file size for display
 */
function formatFileSize(bytes: number): string {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

/**
 * Check if file type is allowed
 */
export function isAllowedFileType(file: File): boolean {
    const allowedTypes = [
        'application/pdf',
        'image/png',
        'image/jpeg',
        'image/jpg',
        'image/webp',
    ];
    return allowedTypes.includes(file.type);
}

/**
 * Get file extension from filename
 */
export function getFileExtension(filename: string): string {
    return filename.split('.').pop()?.toLowerCase() || '';
}

/**
 * Generate unique filename
 */
export function generateUniqueFilename(originalName: string): string {
    const ext = getFileExtension(originalName);
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 8);
    return `${timestamp}-${random}.${ext}`;
}
