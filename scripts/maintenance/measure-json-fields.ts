import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const targets = [
    { table: 'ProcessingJob', column: 'metadata' },
    { table: 'Page', column: 'analysisData' },
    { table: 'CharacterProfile', column: 'outfits' },
    { table: 'CharacterProfile', column: 'sources' },
    { table: 'CharacterLibraryEntry', column: 'outfits' },
    { table: 'CharacterLibraryEntry', column: 'sources' },
    { table: 'ProjectReference', column: 'extractedData' },
    { table: 'Notification', column: 'metadata' },
];

type ColumnMetrics = {
    total: number;
    populated: number;
    avg_bytes: number | null;
    max_bytes: number | null;
};

async function columnExists(table: string, column: string): Promise<boolean> {
    const [row] = await prisma.$queryRaw<Array<{ exists: boolean }>>`
        SELECT EXISTS (
            SELECT 1
            FROM information_schema.columns
            WHERE table_schema = 'public'
              AND table_name = ${table}
              AND column_name = ${column}
        ) AS "exists";
    `;

    return Boolean(row?.exists);
}

async function measureColumn(table: string, column: string): Promise<ColumnMetrics | null> {
    if (!await columnExists(table, column)) {
        return null;
    }

    const query = `
        SELECT
            COUNT(*)::int AS total,
            COUNT(*) FILTER (WHERE "${column}" IS NOT NULL)::int AS populated,
            AVG(pg_column_size("${column}"))::int AS avg_bytes,
            MAX(pg_column_size("${column}"))::int AS max_bytes
        FROM "${table}";
    `;

    const [row] = await prisma.$queryRawUnsafe<ColumnMetrics[]>(query);
    return row ?? null;
}

async function main() {
    console.log('📏 Measuring JSON field sizes (pg_column_size)...');

    for (const target of targets) {
        const metrics = await measureColumn(target.table, target.column);
        if (!metrics) {
            console.log(`- ${target.table}.${target.column}: skipped (missing column)`);
            continue;
        }

        console.log(
            `- ${target.table}.${target.column}: rows=${metrics.total}, populated=${metrics.populated}, avg=${metrics.avg_bytes ?? 0} bytes, max=${metrics.max_bytes ?? 0} bytes`
        );
    }
}

main()
    .catch((error) => {
        console.error('❌ Measurement failed:', error);
        process.exitCode = 1;
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
