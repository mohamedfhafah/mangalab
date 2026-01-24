import { prisma } from '../../src/lib/db/prisma';
import { syncProjectProcessingState } from '../../src/lib/processing/project-processing';

const run = async () => {
    const projects = await prisma.project.findMany({
        select: { id: true, name: true },
    });

    for (const project of projects) {
        const snapshot = await syncProjectProcessingState(project.id);
        console.log(
            `[sync] ${project.id} (${project.name}) -> ${snapshot.status} ` +
            `(total=${snapshot.total}, completed=${snapshot.completed}, failed=${snapshot.failed}, pending=${snapshot.pending})`
        );
    }
};

run()
    .catch((error) => {
        console.error('Failed to reconcile project processing state', error);
        process.exitCode = 1;
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
