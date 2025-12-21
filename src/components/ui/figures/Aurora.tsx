'use client';

import { useTheme } from 'next-themes';
import { useEffect, useState } from 'react';

export function Aurora() {
    const { resolvedTheme } = useTheme();
    const [mounted, setMounted] = useState(false);

    // Use queueMicrotask to avoid synchronous setState cascade
    useEffect(() => {
        queueMicrotask(() => setMounted(true));
    }, []);

    if (!mounted) return null;

    // Only show Aurora in Dark Mode
    if (resolvedTheme === 'light') return null;

    return (
        <div className="fixed inset-0 z-[-1] overflow-hidden pointer-events-none">
            <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[50%] bg-primary/20 blur-[120px] rounded-full animate-blob mix-blend-screen" />
            <div className="absolute top-[20%] right-[-10%] w-[40%] h-[60%] bg-secondary/20 blur-[120px] rounded-full animate-blob animation-delay-2000 mix-blend-screen" />
            <div className="absolute bottom-[-20%] left-[20%] w-[60%] h-[50%] bg-accent/10 blur-[120px] rounded-full animate-blob animation-delay-4000 mix-blend-screen" />
            <div className="absolute inset-0 opacity-[0.03] mix-blend-overlay bg-gradient-to-br from-white/5 to-transparent"></div>
        </div>
    );
}
