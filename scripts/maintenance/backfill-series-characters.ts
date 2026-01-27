import { PrismaClient, Prisma } from '@prisma/client';

const prisma = new PrismaClient();
const dryRun = process.argv.includes('--dry-run');

async function main() {
    console.log(`🔄 Backfilling series + characters${dryRun ? ' (dry-run)' : ''}...`);

    const projects = await prisma.project.findMany({
        where: { seriesId: null },
        include: { characterProfiles: true },
    });

    let createdSeries = 0;
    let updatedProjects = 0;
    let createdCharacters = 0;
    let createdPalettes = 0;
    let createdReferences = 0;

    for (const project of projects) {
        const seriesName = project.name.trim() || 'Untitled Series';

        if (dryRun) {
            console.log(`- Project ${project.id} -> Series "${seriesName}" (${project.characterProfiles.length} profiles)`);
            continue;
        }

        await prisma.$transaction(async (tx) => {
            let series = await tx.series.findFirst({
                where: {
                    userId: project.userId,
                    name: { equals: seriesName, mode: 'insensitive' },
                },
            });

            if (!series) {
                series = await tx.series.create({
                    data: { userId: project.userId, name: seriesName },
                });
                createdSeries += 1;
            }

            await tx.project.update({
                where: { id: project.id },
                data: { seriesId: series.id },
            });
            updatedProjects += 1;

            const existingNames = new Set(
                (await tx.seriesCharacter.findMany({
                    where: { seriesId: series.id },
                    select: { name: true },
                })).map(row => row.name.toLowerCase())
            );

            for (const profile of project.characterProfiles) {
                const key = profile.name.toLowerCase();
                if (existingNames.has(key)) {
                    continue;
                }

                const seriesCharacter = await tx.seriesCharacter.create({
                    data: {
                        seriesId: series.id,
                        name: profile.name,
                        description: profile.description,
                        aliases: profile.aliases,
                        features: profile.features,
                    },
                });
                createdCharacters += 1;
                existingNames.add(key);

                await tx.characterPalette.create({
                    data: {
                        seriesCharacterId: seriesCharacter.id,
                        label: 'Backfilled palette',
                        hairColor: profile.hairColor,
                        eyeColor: profile.eyeColor,
                        skinTone: profile.skinTone,
                        outfits: profile.outfits as Prisma.InputJsonValue,
                        confidence: null,
                        source: 'backfill',
                        meta: {
                            projectId: project.id,
                            profileId: profile.id,
                        } as Prisma.InputJsonValue,
                    },
                });
                createdPalettes += 1;

                if (profile.referenceImageUrl) {
                    await tx.referenceAsset.create({
                        data: {
                            seriesId: series.id,
                            seriesCharacterId: seriesCharacter.id,
                            imageUrl: profile.referenceImageUrl,
                            label: 'Backfilled reference',
                            confidence: null,
                        },
                    });
                    createdReferences += 1;
                }
            }
        });
    }

    if (dryRun) {
        console.log('✅ Dry-run complete. No changes were applied.');
        return;
    }

    console.log('✅ Backfill complete.');
    console.log(`   - Series created: ${createdSeries}`);
    console.log(`   - Projects linked: ${updatedProjects}`);
    console.log(`   - Characters created: ${createdCharacters}`);
    console.log(`   - Palettes created: ${createdPalettes}`);
    console.log(`   - References created: ${createdReferences}`);
}

main()
    .catch((error) => {
        console.error('❌ Backfill failed:', error);
        process.exitCode = 1;
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
