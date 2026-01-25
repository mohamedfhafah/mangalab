import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { access, readFile, rm, writeFile, mkdir } from 'fs/promises';
import path from 'path';

const authMock = vi.hoisted(() => vi.fn());
const blobMocks = vi.hoisted(() => ({
    put: vi.fn(),
    del: vi.fn(),
    list: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({
    auth: authMock,
}));

vi.mock('@vercel/blob', () => blobMocks);

const localUploadRoot = path.join(process.cwd(), 'public', 'uploads');
const originalEnv = {
    BLOB_READ_WRITE_TOKEN: process.env.BLOB_READ_WRITE_TOKEN,
    LOCAL_UPLOAD_ROOT: process.env.LOCAL_UPLOAD_ROOT,
};
const PNG_HEADER = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const VALID_PNG = Buffer.concat([PNG_HEADER, Buffer.from('png-data')]);
const PDF_SAMPLE = Buffer.from('%PDF-1.7 sample');

async function loadStorage(blobToken?: string) {
    if (blobToken) {
        process.env.BLOB_READ_WRITE_TOKEN = blobToken;
    } else {
        delete process.env.BLOB_READ_WRITE_TOKEN;
    }
    process.env.LOCAL_UPLOAD_ROOT = localUploadRoot;
    vi.resetModules();
    return await import('./index');
}

describe('storage', () => {
    const baseDir = path.join(localUploadRoot, 'user-1');
    const baseUser = {
        id: 'user-1',
        name: 'Test User',
        email: 'user@example.com',
        plan: 'FREE',
        credits: 0,
        isUnlimited: false,
    };

    beforeEach(() => {
        vi.clearAllMocks();
        authMock.mockResolvedValue({ user: baseUser });
    });

    afterEach(async () => {
        await rm(baseDir, { recursive: true, force: true });
        if (originalEnv.BLOB_READ_WRITE_TOKEN === undefined) {
            delete process.env.BLOB_READ_WRITE_TOKEN;
        } else {
            process.env.BLOB_READ_WRITE_TOKEN = originalEnv.BLOB_READ_WRITE_TOKEN;
        }
        if (originalEnv.LOCAL_UPLOAD_ROOT === undefined) {
            delete process.env.LOCAL_UPLOAD_ROOT;
        } else {
            process.env.LOCAL_UPLOAD_ROOT = originalEnv.LOCAL_UPLOAD_ROOT;
        }
        vi.unstubAllGlobals();
    });

    it('uploads files locally when blob token is absent', async () => {
        const { uploadFile } = await loadStorage();
        const result = await uploadFile(VALID_PNG, 'tests', 'sample.png', 'image/png');

        expect(result.url).toMatch(/^\/uploads\/user-1\/tests\/\d+-sample\.png$/);
        const filePath = path.join(localUploadRoot, result.pathname);
        const stored = await readFile(filePath);
        expect(stored.subarray(0, PNG_HEADER.length).equals(PNG_HEADER)).toBe(true);
    });

    it('rejects uploads when unauthenticated', async () => {
        authMock.mockResolvedValue(null);
        const { uploadFile } = await loadStorage();

        await expect(uploadFile(Buffer.from('test'), 'tests', 'sample.png', 'image/png')).rejects.toThrow('Unauthorized');
    });

    it('rejects unsupported file extensions', async () => {
        const { uploadFile } = await loadStorage();
        await expect(uploadFile(Buffer.from('test'), 'tests', 'sample.exe', 'application/octet-stream')).rejects.toThrow('File type not allowed');
    });

    it('rejects unsupported MIME types for allowed extensions', async () => {
        const { uploadFile } = await loadStorage();
        await expect(uploadFile(Buffer.from('test'), 'tests', 'sample.png', 'text/plain')).rejects.toThrow('MIME type not allowed');
    });

    it('rejects spoofed MIME types for uploadFileForUser', async () => {
        const { uploadFileForUser } = await loadStorage();
        await expect(
            uploadFileForUser('user-1', Buffer.from('test'), 'tests', 'sample.png', 'text/plain')
        ).rejects.toThrow('MIME type not allowed');
    });

    it('uploads blobs locally', async () => {
        const { uploadFile } = await loadStorage();
        const payload = new Blob([VALID_PNG], { type: 'image/png' });

        const result = await uploadFile(payload, 'tests', 'sample.png', 'image/png');

        const filePath = path.join(localUploadRoot, result.pathname);
        const stored = await readFile(filePath);
        expect(stored.subarray(0, PNG_HEADER.length).equals(PNG_HEADER)).toBe(true);
        expect(result.size).toBe(payload.size);
    });

    it('sanitizes paths for uploadFileForUser', async () => {
        const { uploadFileForUser } = await loadStorage();
        const result = await uploadFileForUser(
            'user-1/../../evil',
            VALID_PNG,
            '../bad/dir',
            'sample.png',
            'image/png'
        );

        expect(result.pathname).not.toMatch(/\.\./);
        expect(result.pathname).not.toMatch(/\\/);
        expect(result.pathname).toContain('user-1evil');
        expect(result.pathname).toContain('bad/dir');
    });

    it('reads local uploads as base64', async () => {
        const { getFileAsBase64 } = await loadStorage();
        const folder = path.join(localUploadRoot, 'user-1', 'base64');
        await mkdir(folder, { recursive: true });
        const filePath = path.join(folder, 'sample.txt');
        await writeFile(filePath, 'hello');

        const base64 = await getFileAsBase64('/uploads/user-1/base64/sample.txt');
        expect(Buffer.from(base64, 'base64').toString()).toBe('hello');
    });

    it('reads local uploads as buffer', async () => {
        const { getFileBuffer } = await loadStorage();
        const folder = path.join(localUploadRoot, 'user-1', 'buffer');
        await mkdir(folder, { recursive: true });
        const filePath = path.join(folder, 'sample.txt');
        await writeFile(filePath, 'buffer-data');

        const buffer = await getFileBuffer('/uploads/user-1/buffer/sample.txt');
        expect(buffer.toString()).toBe('buffer-data');
    });

    it('reads remote uploads as base64', async () => {
        const { getFileAsBase64 } = await loadStorage();
        const buf = Buffer.from('remote');
        const arrayBuffer = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
        const fetchMock = vi.fn().mockResolvedValue({
            ok: true,
            arrayBuffer: vi.fn().mockResolvedValue(arrayBuffer),
        });
        vi.stubGlobal('fetch', fetchMock);

        const base64 = await getFileAsBase64('https://example.com/file.png');
        expect(Buffer.from(base64, 'base64').toString()).toBe('remote');
    });

    it('reads remote uploads as buffer', async () => {
        const { getFileBuffer } = await loadStorage();
        const buf = Buffer.from('remote-buffer');
        const arrayBuffer = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
        const fetchMock = vi.fn().mockResolvedValue({
            ok: true,
            arrayBuffer: vi.fn().mockResolvedValue(arrayBuffer),
        });
        vi.stubGlobal('fetch', fetchMock);

        const buffer = await getFileBuffer('https://example.com/file.png');
        expect(buffer.toString()).toBe('remote-buffer');
    });

    it('throws when remote fetch fails', async () => {
        const { getFileAsBase64 } = await loadStorage();
        const fetchMock = vi.fn().mockResolvedValue({
            ok: false,
            arrayBuffer: vi.fn(),
        });
        vi.stubGlobal('fetch', fetchMock);

        await expect(getFileAsBase64('https://example.com/file.png')).rejects.toThrow('Failed to fetch file');
    });

    it('throws when URL format is unsupported', async () => {
        const { getFileAsBase64 } = await loadStorage();

        await expect(getFileAsBase64('ftp://example.com/file.png')).rejects.toThrow('Unsupported file URL format');
    });

    it('lists files from local storage', async () => {
        const { listFiles } = await loadStorage();
        const folder = path.join(localUploadRoot, 'user-1', 'listing');
        await mkdir(folder, { recursive: true });
        await writeFile(path.join(folder, 'one.png'), '1');
        await writeFile(path.join(folder, 'two.png'), '2');

        const files = await listFiles('listing', 'user-1');
        expect(files).toHaveLength(2);
        expect(files[0]).toHaveProperty('pathname');
    });

    it('returns empty list when local directory is missing', async () => {
        const { listFiles } = await loadStorage();

        const files = await listFiles('missing', 'user-1');

        expect(files).toEqual([]);
    });

    it('deletes local files by url', async () => {
        const { deleteFile } = await loadStorage();
        const folder = path.join(localUploadRoot, 'user-1', 'delete');
        await mkdir(folder, { recursive: true });
        const filePath = path.join(folder, 'remove.png');
        await writeFile(filePath, 'bye');

        await deleteFile('/uploads/user-1/delete/remove.png');
        await expect(access(filePath)).rejects.toThrow();
    });

    it('uses Vercel Blob when token is configured', async () => {
        blobMocks.put.mockResolvedValue({ url: 'https://blob.dev/file', pathname: 'user-1/tests/file.png' });
        const { uploadFile } = await loadStorage('token');

        const result = await uploadFile(VALID_PNG, 'tests', 'file.png', 'image/png');
        expect(blobMocks.put).toHaveBeenCalled();
        expect(result.url).toBe('https://blob.dev/file');
    });

    it('lists files from Vercel Blob when configured', async () => {
        blobMocks.list.mockResolvedValue({ blobs: [{ pathname: 'user-1/tests/file.png' }] });
        const { listFiles } = await loadStorage('token');

        const files = await listFiles('tests', 'user-1');
        expect(blobMocks.list).toHaveBeenCalledWith({ prefix: 'user-1/tests/' });
        expect(files).toHaveLength(1);
    });

    it('deletes blob files when configured', async () => {
        const { deleteFile } = await loadStorage('token');
        await deleteFile('https://blob.dev/file');
        expect(blobMocks.del).toHaveBeenCalledWith('https://blob.dev/file');
    });

    it('exposes helper utilities', async () => {
        const { isAllowedFileType, getFileExtension, generateUniqueFilename } = await loadStorage();

        expect(isAllowedFileType({ type: 'image/png' } as File)).toBe(true);
        expect(isAllowedFileType({ type: 'application/zip' } as File)).toBe(false);
        expect(getFileExtension('photo.JPG')).toBe('jpg');

        vi.spyOn(Date, 'now').mockReturnValue(1700000000000);
        vi.spyOn(Math, 'random').mockReturnValue(0.123456);
        expect(generateUniqueFilename('photo.png')).toBe('1700000000000-4fzyo8.png');
    });

    // ===== Additional Edge Case Tests =====

    it('rejects files exceeding size limit with formatted message', async () => {
        const { uploadFile } = await loadStorage();
        // Create a buffer larger than likely allowed (simulate >50MB)
        const largeBuffer = Buffer.alloc(51 * 1024 * 1024);

        await expect(
            uploadFile(largeBuffer, 'tests', 'large.png', 'image/png')
        ).rejects.toThrow('File too large');
    });

    it('rejects spoofed content signatures', async () => {
        const { uploadFile } = await loadStorage();
        await expect(
            uploadFile(PDF_SAMPLE, 'tests', 'sample.png', 'image/png')
        ).rejects.toThrow('File content does not match extension');
    });

    it('rejects mismatched MIME when content signature differs', async () => {
        const { uploadFile } = await loadStorage();
        await expect(
            uploadFile(PDF_SAMPLE, 'tests', 'sample.pdf', 'image/png')
        ).rejects.toThrow('File content does not match MIME type');
    });

    it('handles delete of non-existent local file gracefully', async () => {
        const { deleteFile } = await loadStorage();

        // Should not throw even if file doesn't exist
        await expect(deleteFile('/uploads/user-1/nonexistent/file.png')).resolves.toBeUndefined();
    });

    it('ignores non-matching URL formats on delete', async () => {
        const { deleteFile } = await loadStorage();

        // Should not throw for non-http, non-/uploads paths
        await expect(deleteFile('file:///local/path.png')).resolves.toBeUndefined();
    });
});
