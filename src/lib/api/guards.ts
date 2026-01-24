import 'server-only';

import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/db/prisma';
import type { Session } from 'next-auth';
import type { Prisma, Project } from '@prisma/client';

type GuardResponse = { response: NextResponse };

export type AuthResult = { session: Session; userId: string } | GuardResponse;

type RequireSessionOptions = {
    onUnauthorized?: () => NextResponse;
};

export async function requireSession(options: RequireSessionOptions = {}): Promise<AuthResult> {
    const session = await auth();

    if (!session?.user?.id) {
        const response = options.onUnauthorized
            ? options.onUnauthorized()
            : NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

        return { response };
    }

    const userId = session.user.id;
    const sessionId = (session.user as { sessionId?: string }).sessionId;

    if (sessionId) {
        const activeSession = await prisma.userSession.findFirst({
            where: {
                id: sessionId,
                userId,
                revokedAt: null,
                expiresAt: { gt: new Date() },
            },
            select: { id: true },
        });

        if (!activeSession) {
            const response = options.onUnauthorized
                ? options.onUnauthorized()
                : NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

            return { response };
        }
    } else {
        const userExists = await prisma.user.findUnique({
            where: { id: userId },
            select: { id: true },
        });

        if (!userExists) {
            const response = options.onUnauthorized
                ? options.onUnauthorized()
                : NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

            return { response };
        }
    }

    return { session, userId };
}

type ProjectQuery = {
    include?: Prisma.ProjectInclude;
    select?: Prisma.ProjectSelect;
};

type ProjectPayload<T extends ProjectQuery | undefined> =
    T extends { select: Prisma.ProjectSelect }
        ? Prisma.ProjectGetPayload<{ select: T['select'] }>
        : T extends { include: Prisma.ProjectInclude }
            ? Prisma.ProjectGetPayload<{ include: T['include'] }>
            : Project;

type RequireProjectOptions = {
    onNotFound?: () => NextResponse;
};

export async function requireProject<T extends ProjectQuery | undefined>(
    projectId: string,
    userId: string,
    query?: T,
    options: RequireProjectOptions = {}
): Promise<{ project: ProjectPayload<T> } | GuardResponse> {
    const project = await prisma.project.findFirst({
        where: { id: projectId, userId },
        ...(query ?? {}),
    });

    if (!project) {
        const response = options.onNotFound
            ? options.onNotFound()
            : NextResponse.json({ error: 'Project not found' }, { status: 404 });

        return { response };
    }

    return { project: project as ProjectPayload<T> };
}
