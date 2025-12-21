'use client';

import { useState, useRef, useEffect } from 'react';
import { cn } from '@/lib/utils';
import { ZoomIn, ZoomOut } from 'lucide-react';

interface ZoomableImageProps {
    src: string;
    alt: string;
    className?: string;
}

export function ZoomableImage({ src, alt, className }: ZoomableImageProps) {
    const [scale, setScale] = useState(1);
    const [position, setPosition] = useState({ x: 0, y: 0 });
    const [isDragging, setIsDragging] = useState(false);
    const [startPos, setStartPos] = useState({ x: 0, y: 0 });
    const containerRef = useRef<HTMLDivElement>(null);

    // Reset zoom when src changes
    // Use queueMicrotask to avoid synchronous setState cascade
    useEffect(() => {
        queueMicrotask(() => {
            setScale(1);
            setPosition({ x: 0, y: 0 });
        });
    }, [src]);

    const handleWheel = (e: React.WheelEvent) => {
        if (e.ctrlKey || e.metaKey || scale > 1) {
            e.preventDefault();
            e.stopPropagation();
        }

        const delta = -e.deltaY * 0.002;
        const newScale = Math.min(Math.max(1, scale + delta), 4);

        setScale(newScale);

        if (newScale === 1) {
            setPosition({ x: 0, y: 0 });
        }
    };

    const handleMouseDown = (e: React.MouseEvent) => {
        if (scale > 1) {
            setIsDragging(true);
            setStartPos({ x: e.clientX - position.x, y: e.clientY - position.y });
        }
    };

    const handleMouseMove = (e: React.MouseEvent) => {
        if (isDragging && scale > 1) {
            setPosition({
                x: e.clientX - startPos.x,
                y: e.clientY - startPos.y
            });
        }
    };

    const handleMouseUp = () => {
        setIsDragging(false);
    };

    const resetZoom = () => {
        setScale(1);
        setPosition({ x: 0, y: 0 });
    };

    return (
        <div
            ref={containerRef}
            className={cn("relative overflow-hidden w-full h-full flex items-center justify-center bg-black/5 rounded-lg group", className)}
            onWheel={handleWheel}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
        >
            <div
                className="transition-transform duration-75 ease-out will-change-transform cursor-grab active:cursor-grabbing"
                style={{
                    transform: `scale(${scale}) translate(${position.x / scale}px, ${position.y / scale}px)`,
                    maxWidth: '100%',
                    maxHeight: '100%'
                }}
            >
                <img
                    src={src}
                    alt={alt}
                    className="max-h-full max-w-full object-contain pointer-events-none select-none"
                    draggable={false}
                />
            </div>

            {/* Zoom Controls Overlay */}
            <div className="absolute bottom-4 right-4 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity bg-black/60 backdrop-blur-md rounded-full p-1 border border-white/10 shadow-xl z-20">
                <button onClick={() => setScale(s => Math.max(1, s - 0.5))} className="p-2 hover:bg-white/20 rounded-full text-white"><ZoomOut size={16} /></button>
                <button onClick={resetZoom} className="p-2 hover:bg-white/20 rounded-full text-white text-xs font-mono w-12">{Math.round(scale * 100)}%</button>
                <button onClick={() => setScale(s => Math.min(4, s + 0.5))} className="p-2 hover:bg-white/20 rounded-full text-white"><ZoomIn size={16} /></button>
            </div>
        </div>
    );
}
