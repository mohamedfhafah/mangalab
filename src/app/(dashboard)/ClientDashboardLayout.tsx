'use client';

import { Button } from '@/components/ui/Button';

export function ClientDashboardLayout({ children }: { children: React.ReactNode }) {
    return (
        <div className="flex min-h-[calc(100vh-73px)]">
            <main className="flex-1 w-full bg-transparent relative">
                <div className="w-full h-full p-4 md:p-8">
                    {children}
                </div>
            </main>
        </div>
    );
}
