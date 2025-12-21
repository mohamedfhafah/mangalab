'use client';

import React, { useEffect, useState } from 'react';
import { useTheme } from 'next-themes';
import { cn } from '@/lib/utils';

// Japanese Onomatopoeia with gradient and glow
const MangaSFX = ({ text, className, delay = 0 }: { text: string; className: string; delay?: number }) => (
    <div
        className={cn(
            "absolute font-black pointer-events-none select-none animate-float-panel",
            "bg-gradient-to-br from-foreground/5 via-primary/5 to-secondary/5 bg-clip-text text-transparent",
            "dark:from-foreground/10 dark:via-primary/10 dark:to-secondary/10",
            "drop-shadow-[0_0_20px_rgba(139,92,246,0.1)] dark:drop-shadow-[0_0_30px_rgba(139,92,246,0.2)]",
            className
        )}
        style={{ animationDelay: `${delay}s`, animationDuration: '15s' }}
    >
        {text}
    </div>
);

// Floating manga panel with subtle neon border
const MangaPanel = ({ className, delay = 0 }: { className?: string; delay?: number }) => (
    <div
        className={cn(
            "absolute border border-primary/5 dark:border-primary/10 bg-gradient-to-br from-background/5 to-primary/[0.02] backdrop-blur-[2px] rounded-lg animate-float-panel",
            "shadow-[0_0_30px_rgba(139,92,246,0.03)] dark:shadow-[0_0_40px_rgba(139,92,246,0.08)]",
            className
        )}
        style={{ animationDelay: `${delay}s`, animationDuration: '20s' }}
    />
);

// Speed lines radiating from corners
const SpeedLinesCorner = ({ position }: { position: 'top-left' | 'bottom-right' }) => (
    <div className={cn(
        "absolute w-96 h-96 opacity-[0.03] dark:opacity-[0.06]",
        position === 'top-left' ? "top-0 left-0 rotate-[45deg] -translate-x-1/2 -translate-y-1/2" : "bottom-0 right-0 rotate-[-135deg] translate-x-1/2 translate-y-1/2"
    )}>
        <svg viewBox="0 0 100 100" className="w-full h-full text-foreground">
            {Array.from({ length: 12 }).map((_, i) => (
                <line
                    key={i}
                    x1="50" y1="50"
                    x2={50 + 50 * Math.cos((i * 15 * Math.PI) / 180)}
                    y2={50 + 50 * Math.sin((i * 15 * Math.PI) / 180)}
                    stroke="currentColor"
                    strokeWidth="1"
                    strokeLinecap="round"
                />
            ))}
        </svg>
    </div>
);

// Halftone dots pattern
const HalftonePattern = () => (
    <div className="absolute inset-0 opacity-[0.015] dark:opacity-[0.025] pointer-events-none overflow-hidden">
        <div
            className="absolute inset-0 bg-[radial-gradient(circle,currentColor_1px,transparent_1px)] bg-[size:40px_40px] animate-halftone-scroll"
            style={{ transform: 'rotate(-5deg) scale(1.5)' }}
        />
    </div>
);

// Ink splash decorations
const InkSplash = ({ className }: { className?: string }) => (
    <div className={cn("absolute opacity-[0.02] dark:opacity-[0.04]", className)}>
        <svg viewBox="0 0 100 100" className="w-full h-full text-foreground">
            <circle cx="50" cy="50" r="30" fill="currentColor" />
            <ellipse cx="25" cy="55" rx="12" ry="8" fill="currentColor" />
            <ellipse cx="80" cy="40" rx="8" ry="12" fill="currentColor" />
            <circle cx="65" cy="75" r="8" fill="currentColor" />
        </svg>
    </div>
);

export function MangaBackground() {
    const { resolvedTheme } = useTheme();
    const [mounted, setMounted] = useState(false);

    // Use queueMicrotask to avoid synchronous setState cascade
    useEffect(() => {
        queueMicrotask(() => setMounted(true));
    }, []);

    if (!mounted) return null;

    const isDark = resolvedTheme === 'dark';

    return (
        <div className="fixed inset-0 overflow-hidden pointer-events-none -z-10 transition-colors duration-1000">
            {/* Base Layer: Subtle gradient texture */}
            <div className={cn(
                "absolute inset-0 mix-blend-multiply pointer-events-none transition-opacity duration-1000",
                isDark
                    ? "bg-[radial-gradient(circle_at_50%_50%,rgba(255,255,255,0.02)_1px,transparent_1px)] bg-[size:4px_4px] opacity-30"
                    : "bg-[radial-gradient(circle_at_50%_50%,rgba(0,0,0,0.01)_1px,transparent_1px)] bg-[size:3px_3px] opacity-20"
            )} />

            {/* Halftone dots layer */}
            <HalftonePattern />

            {/* Speed lines in corners */}
            <SpeedLinesCorner position="top-left" />
            <SpeedLinesCorner position="bottom-right" />

            {/* Ink splashes */}
            <InkSplash className="w-48 h-48 top-[10%] right-[15%] rotate-12" />
            <InkSplash className="w-32 h-32 bottom-[25%] left-[10%] -rotate-45" />

            {/* Floating Manga Panels */}
            <MangaPanel className="w-48 h-64 top-[8%] left-[3%] rotate-[-3deg]" delay={0} />
            <MangaPanel className="w-72 h-40 bottom-[12%] right-[5%] rotate-[2deg]" delay={3} />
            <MangaPanel className="w-36 h-36 top-[55%] right-[12%] rotate-[-8deg]" delay={6} />

            {/* Japanese Onomatopoeia - The WOW Factor */}
            {/* ドキドキ = Heartbeat / Excitement */}
            <MangaSFX text="ドキドキ" className="text-7xl md:text-8xl top-[15%] left-[8%] rotate-[-8deg] tracking-tight" delay={0} />

            {/* バーン = BANG / Impact */}
            <MangaSFX text="バーン" className="text-8xl md:text-9xl bottom-[25%] right-[8%] rotate-[5deg] tracking-tighter" delay={2} />

            {/* ワクワク = Excitement / Anticipation */}
            <MangaSFX text="ワクワク" className="text-6xl md:text-7xl top-[50%] left-[25%] rotate-[3deg]" delay={4} />

            {/* キラキラ = Sparkle / Glitter */}
            <MangaSFX text="キラキラ" className="text-5xl md:text-6xl top-[35%] right-[20%] rotate-[-5deg]" delay={6} />

            {/* シュッ = Whoosh / Swift movement */}
            <MangaSFX text="シュッ" className="text-6xl bottom-[45%] left-[5%] rotate-[12deg]" delay={8} />

            {/* Subtle Primary/Secondary Glows */}
            <div className={cn(
                "absolute -top-32 -right-32 w-96 h-96 blur-[150px] rounded-full pointer-events-none transition-all duration-1000",
                isDark ? "bg-primary/8" : "bg-primary/3"
            )} />
            <div className={cn(
                "absolute -bottom-32 -left-32 w-96 h-96 blur-[150px] rounded-full pointer-events-none transition-all duration-1000",
                isDark ? "bg-secondary/8" : "bg-secondary/3"
            )} />
        </div>
    );
}

export default MangaBackground;
