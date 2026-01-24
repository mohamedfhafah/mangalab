import { Plan } from '@prisma/client';
import 'next-auth';
import 'next-auth/jwt';

declare module 'next-auth' {
    interface Session {
        user: {
            id: string;
            name: string;
            email: string;
            image?: string;
            plan: Plan;
            credits: number;
            isUnlimited: boolean;
            isAdmin?: boolean;
            hasPassword?: boolean;
            sessionId?: string;
        };
    }

    interface User {
        id: string;
        name: string;
        email: string;
        image?: string;
        plan?: Plan;
        credits?: number;
        isUnlimited?: boolean;
        isAdmin?: boolean;
        hasPassword?: boolean;
        sessionId?: string;
    }
}

declare module 'next-auth/jwt' {
    interface JWT {
        id: string;
        plan: Plan;
        credits: number;
        isUnlimited: boolean;
        isAdmin?: boolean;
        hasPassword?: boolean;
        sessionId?: string;
    }
}
