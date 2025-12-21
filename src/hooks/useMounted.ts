'use client';

import { useState, useEffect } from 'react';

/**
 * Custom hook to safely detect client-side mounting.
 * This avoids hydration mismatches with server-rendered content
 * while satisfying React's rules about setting state in effects.
 * 
 * Usage:
 * const mounted = useMounted();
 * if (!mounted) return <ServerFallback />;
 * return <ClientOnlyContent />;
 */
export function useMounted(): boolean {
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        // Using a microtask to batch with other React updates
        // and avoid synchronous state updates in effects
        queueMicrotask(() => {
            setMounted(true);
        });
    }, []);

    return mounted;
}

export default useMounted;
