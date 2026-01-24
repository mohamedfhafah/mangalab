import { NextRequest, NextResponse } from 'next/server';
import { readFile } from 'fs/promises';
import path from 'path';
import archiver from 'archiver';
import { PDFDocument } from 'pdf-lib';
import sharp from 'sharp';
import { PassThrough } from 'stream';
import { createLogger } from '@/lib/utils/logger';
import { requireProject, requireSession } from '@/lib/api/guards';

const logger = createLogger('project-download');

// GET /api/projects/[id]/download - Download project pages as ZIP or PDF
export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const authResult = await requireSession({
            onUnauthorized: () => new NextResponse('Unauthorized', { status: 401 }),
        });
        if ('response' in authResult) {
            return authResult.response;
        }
        const { userId } = authResult;

        const { id } = await params;
        const searchParams = request.nextUrl.searchParams;
        const output = searchParams.get('output') || 'zip'; // 'zip' or 'pdf'
        const type = searchParams.get('type') || 'all'; // 'colorized', 'translated', etc.
        const scope = searchParams.get('scope') || 'all'; // 'all' or 'completed'

        const projectResult = await requireProject(
            id,
            userId,
            {
                include: {
                    pages: {
                        where: scope === 'completed' ? { status: 'COMPLETED' } : undefined,
                        orderBy: {
                            pageNumber: 'asc',
                        },
                    },
                },
            },
            { onNotFound: () => new NextResponse('Project not found', { status: 404 }) }
        );
        if ('response' in projectResult) {
            return projectResult.response;
        }
        const { project } = projectResult;

        // Helper to get image buffer
        const getImageBuffer = async (url: string | null): Promise<Buffer | null> => {
            if (!url) return null;
            try {
                if (url.startsWith('/uploads/')) {
                    const filePath = path.join(process.cwd(), 'public', url);
                    return await readFile(filePath);
                } else if (url.startsWith('http')) {
                    const response = await fetch(url);
                    if (response.ok) {
                        return Buffer.from(await response.arrayBuffer());
                    }
                }
            } catch (error) {
                logger.warn(`Failed to load image ${url}`, error);
            }
            return null;
        };

        if (scope === 'completed' && project.pages.length === 0) {
            return new NextResponse('No completed pages available', { status: 400 });
        }

        // PDF Generation
        if (output === 'pdf') {
            const doc = await PDFDocument.create();
            let pageAdded = false;

            for (const page of project.pages) {
                const url = page.colorizedUrl || page.combinedUrl || page.translatedUrl || page.originalUrl;
                try {
                    const buffer = await getImageBuffer(url);
                    if (buffer) {
                        // Convert to PNG using Sharp (handles WebP, JPG, generic sizing)
                        const pngBuffer = await sharp(buffer).png().toBuffer();
                        const metadata = await sharp(pngBuffer).metadata();

                        if (metadata.width && metadata.height) {
                            const image = await doc.embedPng(pngBuffer);
                            const pdfPage = doc.addPage([metadata.width, metadata.height]);
                            pdfPage.drawImage(image, {
                                x: 0,
                                y: 0,
                                width: metadata.width,
                                height: metadata.height,
                            });
                            pageAdded = true;
                        }
                    }
                } catch (error) {
                    logger.warn(`Failed to add page ${page.pageNumber} to PDF`, error);
                }
            }

            if (!pageAdded) {
                doc.addPage();
                doc.getPages()[0].drawText('No images could be processed.');
            }

            const pdfBytes = await doc.save();
            const filename = `${project.name.replace(/[^a-zA-Z0-9]/g, '_')}${scope === 'completed' ? '_completed' : ''}.pdf`;

             
            return new NextResponse(pdfBytes as unknown as BodyInit, {
                headers: {
                    'Content-Type': 'application/pdf',
                    'Content-Disposition': `attachment; filename="${filename}"`,
                    'Content-Length': pdfBytes.length.toString(),
                },
            });
        }

        // ZIP Generation with DEFLATE compression
        const chunks: Buffer[] = [];
        const passthrough = new PassThrough();

        // Collect data from stream
        passthrough.on('data', (chunk) => chunks.push(chunk));

        const archive = archiver('zip', {
            zlib: { level: 6 }, // Compression level 0-9 (6 is a good balance)
        });

        archive.pipe(passthrough);

        // Add files to archive with compression
        for (const page of project.pages) {
            const urls: { name: string; url: string | null }[] = [];

            if (type === 'all' || type === 'original') {
                urls.push({ name: `original-${page.pageNumber.toString().padStart(4, '0')}`, url: page.originalUrl });
            }
            if (type === 'all' || type === 'colorized') {
                urls.push({ name: `colorized-${page.pageNumber.toString().padStart(4, '0')}`, url: page.colorizedUrl });
            }
            if (type === 'all' || type === 'translated') {
                urls.push({ name: `translated-${page.pageNumber.toString().padStart(4, '0')}`, url: page.translatedUrl });
            }
            if (type === 'all' || type === 'combined') {
                urls.push({ name: `combined-${page.pageNumber.toString().padStart(4, '0')}`, url: page.combinedUrl });
            }

            for (const { name, url } of urls) {
                if (!url) continue;

                const buffer = await getImageBuffer(url);
                if (buffer) {
                    // Optimize image before adding (convert to optimized PNG)
                    const ext = url.toLowerCase().endsWith('.png') ? 'png' : 'jpg';
                    let optimizedBuffer: Buffer;

                    try {
                        if (ext === 'png') {
                            // Compress PNG with optimization
                            optimizedBuffer = await sharp(buffer)
                                .png({ compressionLevel: 9, effort: 10 })
                                .toBuffer();
                        } else {
                            // Convert to optimized JPEG
                            optimizedBuffer = await sharp(buffer)
                                .jpeg({ quality: 85, mozjpeg: true })
                                .toBuffer();
                        }
                    } catch {
                        optimizedBuffer = buffer; // Fallback to original
                    }

                    archive.append(optimizedBuffer, { name: `${name}.${ext}` });
                }
            }
        }

        // Finalize the archive
        await archive.finalize();

        // Wait for stream to finish
        await new Promise((resolve, reject) => {
            passthrough.on('end', resolve);
            passthrough.on('error', reject);
        });

        const zipBuffer = Buffer.concat(chunks);
        const filename = `${project.name.replace(/[^a-zA-Z0-9]/g, '_')}_${type}${scope === 'completed' ? '_completed' : ''}.zip`;

        logger.info(`ZIP created: ${(zipBuffer.length / 1024 / 1024).toFixed(2)} MB`);

         
        return new NextResponse(zipBuffer as unknown as BodyInit, {
            headers: {
                'Content-Type': 'application/zip',
                'Content-Disposition': `attachment; filename="${filename}"`,
                'Content-Length': zipBuffer.length.toString(),
            },
        });

    } catch (error) {
        logger.error('Download error', error);
        return new NextResponse('Internal Server Error', { status: 500 });
    }
}
