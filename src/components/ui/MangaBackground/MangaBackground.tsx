'use client';

import React from 'react';
import { cn } from '@/lib/utils';

// Manga-themed SVG components
const SpeechBubble = ({ className }: { className?: string }) => (
    <svg className={className} viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path
            d="M10 5C5 5 2 8 2 13V50C2 55 5 58 10 58H35L45 75L48 58H90C95 58 98 55 98 50V13C98 8 95 5 90 5H10Z"
            stroke="currentColor"
            strokeWidth="2"
            fill="none"
            opacity="0.15"
        />
    </svg>
);

const ActionLines = ({ className }: { className?: string }) => (
    <svg className={className} viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg">
        <g opacity="0.12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
            <line x1="60" y1="60" x2="10" y2="20" />
            <line x1="60" y1="60" x2="5" y2="50" />
            <line x1="60" y1="60" x2="15" y2="80" />
            <line x1="60" y1="60" x2="30" y2="110" />
            <line x1="60" y1="60" x2="110" y2="25" />
            <line x1="60" y1="60" x2="115" y2="55" />
            <line x1="60" y1="60" x2="105" y2="85" />
            <line x1="60" y1="60" x2="85" y2="105" />
        </g>
    </svg>
);

const InkSplash = ({ className }: { className?: string }) => (
    <svg className={className} viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
        <g opacity="0.08" fill="currentColor">
            <circle cx="50" cy="50" r="20" />
            <ellipse cx="25" cy="45" rx="8" ry="6" />
            <ellipse cx="75" cy="40" rx="6" ry="8" />
            <ellipse cx="45" cy="75" rx="7" ry="5" />
            <circle cx="70" cy="70" r="5" />
            <circle cx="35" cy="30" r="4" />
            <circle cx="60" cy="25" r="3" />
        </g>
    </svg>
);

const Screentone = ({ className }: { className?: string }) => (
    <svg className={className} viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
            <pattern id="screentone" x="0" y="0" width="8" height="8" patternUnits="userSpaceOnUse">
                <circle cx="4" cy="4" r="1.5" fill="currentColor" opacity="0.1" />
            </pattern>
        </defs>
        <rect width="80" height="80" fill="url(#screentone)" opacity="0.5" />
    </svg>
);

const SpeedLines = ({ className }: { className?: string }) => (
    <svg className={className} viewBox="0 0 150 60" fill="none" xmlns="http://www.w3.org/2000/svg">
        <g opacity="0.1" stroke="currentColor" strokeWidth="1" strokeLinecap="round">
            <line x1="0" y1="10" x2="140" y2="10" />
            <line x1="10" y1="20" x2="150" y2="20" />
            <line x1="5" y1="30" x2="130" y2="30" />
            <line x1="15" y1="40" x2="145" y2="40" />
            <line x1="0" y1="50" x2="135" y2="50" />
        </g>
    </svg>
);

const ExclamationBurst = ({ className }: { className?: string }) => (
    <svg className={className} viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg">
        <g opacity="0.12" stroke="currentColor" strokeWidth="2">
            <polygon points="40,5 45,30 70,25 50,40 75,55 45,50 40,75 35,50 5,55 30,40 10,25 35,30" fill="none" />
        </g>
    </svg>
);

const Onomatopoeia = ({ className, text }: { className?: string; text: string }) => (
    <div className={cn("absolute font-black tracking-widest text-zinc-500/10 pointer-events-none select-none mix-blend-overlay", className)}>
        {text}
    </div>
);

interface MangaBackgroundProps {
    variant?: 'light' | 'dark';
    intensity?: 'subtle' | 'medium' | 'strong';
}

export default function MangaBackground({
    variant = 'dark',
    intensity = 'subtle'
}: MangaBackgroundProps) {
    return (
        <div className={cn(
            "fixed inset-0 overflow-hidden pointer-events-none -z-10",
            variant === 'dark' ? "text-white" : "text-black",
            intensity === 'subtle' ? "opacity-30" : intensity === 'medium' ? "opacity-50" : "opacity-80"
        )}>
            {/* Floating Speech Bubbles */}
            <SpeechBubble className="absolute w-64 h-auto top-[10%] left-[5%] animate-float opacity-30 rotate-[-5deg]" />
            <SpeechBubble className="absolute w-48 h-auto bottom-[20%] right-[10%] animate-float-delayed opacity-20 rotate-[10deg]" />

            {/* Action Lines */}
            <ActionLines className="absolute w-96 h-96 top-0 right-0 opacity-20" />
            <ActionLines className="absolute w-80 h-80 bottom-0 left-0 rotate-180 opacity-10" />

            {/* Ink Splashes */}
            <InkSplash className="absolute w-64 h-64 top-[30%] right-[20%] opacity-10 rotate-45" />
            <InkSplash className="absolute w-40 h-40 bottom-[15%] left-[25%] opacity-10 -rotate-12" />
            <InkSplash className="absolute w-56 h-56 top-[60%] left-[8%] opacity-5 rotate-90" />

            {/* Screentone Patterns */}
            <Screentone className="absolute w-48 h-48 top-[15%] right-[35%] opacity-10 mix-blend-overlay" />
            <Screentone className="absolute w-64 h-64 bottom-[30%] left-[40%] opacity-10 mix-blend-overlay rotate-45" />

            {/* Speed Lines */}
            <SpeedLines className="absolute w-full h-32 top-[45%] left-0 opacity-5 scale-x-150" />
            <SpeedLines className="absolute w-full h-32 bottom-[10%] left-0 opacity-5 scale-x-125 rotate-2" />

            {/* Exclamation Bursts */}
            <ExclamationBurst className="absolute w-40 h-40 top-[20%] left-[30%] opacity-10 rotate-[-15deg]" />
            <ExclamationBurst className="absolute w-32 h-32 bottom-[40%] right-[5%] opacity-10 rotate-[20deg]" />

            {/* Japanese Onomatopoeia */}
            <Onomatopoeia className="top-[15%] left-[10%] text-8xl rotate-[-15deg]" text="ドキドキ" />
            <Onomatopoeia className="bottom-[25%] right-[15%] text-9xl rotate-[10deg]" text="バーン" />
            <Onomatopoeia className="top-[40%] right-[5%] text-7xl rotate-[5deg]" text="シーン" />
        </div>
    );
}
