import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';

const schemaPath = join(process.cwd(), 'prisma', 'schema.prisma');

const loadModelBlock = (schema: string, modelName: string): string => {
    const match = schema.match(new RegExp(`model\\s+${modelName}\\s+\\{([\\s\\S]*?)\\n\\}`, 'm'));
    if (!match) {
        throw new Error(`Model ${modelName} not found in schema.prisma`);
    }
    return match[1];
};

describe('Prisma schema composite indexes', () => {
    const schema = readFileSync(schemaPath, 'utf8');

    it('keeps project indexes for user timelines', () => {
        const block = loadModelBlock(schema, 'Project');
        expect(block).toMatch(/@@index\(\[userId, createdAt\]\)/);
        expect(block).toMatch(/@@index\(\[userId, updatedAt\]\)/);
    });

    it('keeps processing job queue indexes', () => {
        const block = loadModelBlock(schema, 'ProcessingJob');
        expect(block).toMatch(/@@index\(\[projectId, status, createdAt\]\)/);
    });

    it('keeps page queue indexes', () => {
        const block = loadModelBlock(schema, 'Page');
        expect(block).toMatch(/@@index\(\[projectId, status, pageNumber\]\)/);
    });

    it('keeps usage log security indexes', () => {
        const block = loadModelBlock(schema, 'UsageLog');
        expect(block).toMatch(/@@index\(\[userId, success, createdAt\]\)/);
        expect(block).toMatch(/@@index\(\[ipAddress, createdAt\]\)/);
        expect(block).toMatch(/@@index\(\[fingerprint, createdAt\]\)/);
    });
});
