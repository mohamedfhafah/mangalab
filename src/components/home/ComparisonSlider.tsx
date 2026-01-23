'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import Image from 'next/image';
import { ChevronsLeftRight } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ComparisonSliderProps {
    beforeImage: string;
    afterImage: string;
    alt: string;
    className?: string;
}

export function ComparisonSlider({ beforeImage, afterImage, alt, className }: ComparisonSliderProps) {
    const [sliderPosition, setSliderPosition] = useState(50);
    const [isDragging, setIsDragging] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);
    const isRemote = beforeImage.startsWith('http') || afterImage.startsWith('http');

    const handleMove = (event: React.MouseEvent | React.TouchEvent | PointerEvent) => {
        if (!containerRef.current) return;

        const rect = containerRef.current.getBoundingClientRect();
        const clientX = 'touches' in event ? event.touches[0].clientX : (event as React.MouseEvent).clientX;

        // Calculate position relative to container
        const x = Math.max(0, Math.min(clientX - rect.left, rect.width));
        const percentage = (x / rect.width) * 100;

        setSliderPosition(percentage);
    };

    const handleMouseDown = (e: React.MouseEvent | React.TouchEvent) => {
        setIsDragging(true);
        handleMove(e);
    };

    const handleMouseUp = useCallback(() => {
        setIsDragging(false);
    }, []);

    // Window event handler with proper typing
    const handleWindowMove = useCallback((e: MouseEvent | TouchEvent) => {
        if (!containerRef.current) return;
        const rect = containerRef.current.getBoundingClientRect();
        const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
        const x = Math.max(0, Math.min(clientX - rect.left, rect.width));
        const percentage = (x / rect.width) * 100;
        setSliderPosition(percentage);
    }, []);

    // Global event listeners for dragging outside container
    useEffect(() => {
        if (isDragging) {
            window.addEventListener('mousemove', handleWindowMove);
            window.addEventListener('touchmove', handleWindowMove);
            window.addEventListener('mouseup', handleMouseUp);
            window.addEventListener('touchend', handleMouseUp);
        }
        return () => {
            window.removeEventListener('mousemove', handleWindowMove);
            window.removeEventListener('touchmove', handleWindowMove);
            window.removeEventListener('mouseup', handleMouseUp);
            window.removeEventListener('touchend', handleMouseUp);
        };
    }, [isDragging, handleMouseUp, handleWindowMove]);

    return (
        <div
            ref={containerRef}
            className={cn(
                "relative w-full h-full overflow-hidden rounded-2xl select-none cursor-col-resize shadow-2xl border border-white/10 group",
                className
            )}
            onMouseDown={handleMouseDown}
            onTouchStart={handleMouseDown}
        >
            {/* After Image (Background) - Full Color */}
            <div className="absolute inset-0 w-full h-full">
                <Image
                    src={afterImage}
                    alt={`${alt} After`}
                    fill
                    className="object-cover object-center"
                    priority
                    sizes="100vw"
                    unoptimized={isRemote}
                />
                <div className="absolute top-6 right-6 px-4 py-1.5 bg-black/60 backdrop-blur-md text-white text-xs font-bold uppercase tracking-widest rounded-full pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                    After
                </div>
            </div>

            {/* Before Image (Foreground) - Clipped */}
            <div
                className="absolute inset-0 w-full h-full"
                style={{ clipPath: `inset(0 ${100 - sliderPosition}% 0 0)` }}
            >
                <Image
                    src={beforeImage}
                    alt={`${alt} Before`}
                    fill
                    className="object-cover object-center grayscale contrast-110"
                    priority
                    sizes="100vw"
                    unoptimized={isRemote}
                />
                <div className="absolute top-6 left-6 px-4 py-1.5 bg-black/60 backdrop-blur-md text-white text-xs font-bold uppercase tracking-widest rounded-full pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                    Before
                </div>
            </div>

            {/* Drag Handle */}
            <div
                className="absolute top-0 bottom-0 w-1 bg-white shadow-[0_0_20px_rgba(0,0,0,0.5)] z-20 flex items-center justify-center -translate-x-1/2"
                style={{ left: `${sliderPosition}%` }}
            >
                <div className="flex items-center justify-center w-12 h-12 bg-white rounded-full shadow-[0_4px_12px_rgba(0,0,0,0.3)] border-4 border-transparent bg-clip-content ring-4 ring-white/20 hover:scale-110 transition-transform">
                    <ChevronsLeftRight size={20} className="text-primary" />
                </div>
            </div>
        </div>
    );
}
