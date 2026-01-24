'use client';

import { Suspense } from 'react';
import { PaymentVerifier } from '@/components/billing/PaymentVerifier';

export function ClientDashboardLayout({ children }: { children: React.ReactNode }) {
    return (
        <div className="flex min-h-[calc(100vh-73px)]">
            {/* Payment verification on success redirect */}
            <Suspense fallback={null}>
                <PaymentVerifier />
            </Suspense>

            <div className="flex-1 w-full bg-transparent relative">
                <div className="w-full h-full p-4 md:p-8">
                    {children}
                </div>
            </div>
        </div>
    );
}
