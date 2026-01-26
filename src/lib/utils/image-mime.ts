export type ImageMimeType = 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif';

const SIGNATURES: Array<{
    mime: ImageMimeType;
    ext: string;
    matches: (header: Buffer) => boolean;
}> = [
    {
        mime: 'image/png',
        ext: 'png',
        matches: header =>
            header.length >= 8 &&
            header.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
    },
    {
        mime: 'image/jpeg',
        ext: 'jpg',
        matches: header =>
            header.length >= 3 &&
            header[0] === 0xff &&
            header[1] === 0xd8 &&
            header[2] === 0xff,
    },
    {
        mime: 'image/webp',
        ext: 'webp',
        matches: header =>
            header.length >= 12 &&
            header.subarray(0, 4).toString('ascii') === 'RIFF' &&
            header.subarray(8, 12).toString('ascii') === 'WEBP',
    },
    {
        mime: 'image/gif',
        ext: 'gif',
        matches: header => {
            if (header.length < 6) return false;
            const magic = header.subarray(0, 6).toString('ascii');
            return magic === 'GIF87a' || magic === 'GIF89a';
        },
    },
];

const stripDataUrlPrefix = (value: string): string => {
    const marker = 'base64,';
    const index = value.indexOf(marker);
    if (index === -1) return value;
    return value.slice(index + marker.length);
};

export function detectImageMimeFromBase64(base64: string): ImageMimeType | null {
    if (!base64) return null;
    const cleaned = stripDataUrlPrefix(base64);

    let buffer: Buffer;
    try {
        buffer = Buffer.from(cleaned, 'base64');
    } catch {
        return null;
    }

    for (const signature of SIGNATURES) {
        if (signature.matches(buffer)) {
            return signature.mime;
        }
    }

    return null;
}

export function extensionForImageMime(mime: ImageMimeType): string {
    const match = SIGNATURES.find(signature => signature.mime === mime);
    return match?.ext ?? 'png';
}
