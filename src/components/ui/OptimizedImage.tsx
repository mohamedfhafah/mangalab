'use client';

import NextImage from 'next/image';
import { useState, useEffect } from 'react';
import { cn } from '@/lib/utils';

interface OptimizedImageProps {
    src: string;
    alt: string;
    className?: string;
    priority?: boolean;
    fill?: boolean;
    width?: number;
    height?: number;
    sizes?: string;
    quality?: number;
    onLoad?: () => void;
    onClick?: () => void;
}

/**
 * OptimizedImage - A wrapper around Next.js Image with fallback support
 * 
 * Handles:
 * - Automatic optimization via Next.js (WebP/AVIF conversion, resizing)
 * - Fallback to regular img for non-Next.js compatible URLs
 * - Loading states with skeleton
 * - Error handling
 */
export function OptimizedImage({
    src,
    alt,
    className,
    priority = false,
    fill = false,
    width,
    height,
    sizes = '(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw',
    quality = 75,
    onLoad,
    onClick,
}: OptimizedImageProps) {
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState(false);

    // Check if the image URL is compatible with Next.js Image optimization
    // Using function to compute initial value avoids effect for simple checks
    const isIncompatible = !src ||
        src.startsWith('blob:') ||
        src.startsWith('data:') ||
        src.includes('?t=');

    const [useNativeImg, setUseNativeImg] = useState(isIncompatible);

    // Update when src changes (for dynamic sources)
    // Use queueMicrotask to avoid synchronous setState cascade
    useEffect(() => {
        const shouldUseNative = !src ||
            src.startsWith('blob:') ||
            src.startsWith('data:') ||
            src.includes('?t=');

        if (shouldUseNative !== useNativeImg) {
            queueMicrotask(() => setUseNativeImg(shouldUseNative));
        }
    }, [src, useNativeImg]);

    const handleLoad = () => {
        setIsLoading(false);
        onLoad?.();
    };

    const handleError = () => {
        setError(true);
        setIsLoading(false);
        // Fallback to native img on Next.js Image error
        if (!useNativeImg) {
            setUseNativeImg(true);
            setError(false);
            setIsLoading(true);
        }
    };

    // Show error state
    if (error) {
        return (
            <div className={cn(
                "flex items-center justify-center bg-muted text-muted-foreground text-xs",
                className
            )}>
                Failed to load
            </div>
        );
    }

    // Use native img for incompatible URLs
    if (useNativeImg) {
        return (
            <div className={cn("relative", fill && "w-full h-full")}>
                {isLoading && (
                    <div className={cn(
                        "absolute inset-0 bg-muted animate-pulse rounded",
                        className
                    )} />
                )}
                { }
                <img
                    src={src}
                    alt={alt}
                    loading={priority ? 'eager' : 'lazy'}
                    decoding="async"
                    onLoad={handleLoad}
                    onError={handleError}
                    onClick={onClick}
                    className={cn(
                        isLoading && "opacity-0",
                        "transition-opacity duration-300",
                        className
                    )}
                    style={fill ? {
                        position: 'absolute',
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover'
                    } : { width, height }}
                />
            </div>
        );
    }

    // Use Next.js Image for optimized loading
    return (
        <div className={cn("relative", fill && "w-full h-full")}>
            {isLoading && (
                <div className={cn(
                    "absolute inset-0 bg-muted animate-pulse rounded",
                    className
                )} />
            )}
            <NextImage
                src={src}
                alt={alt}
                fill={fill}
                width={fill ? undefined : width}
                height={fill ? undefined : height}
                sizes={sizes}
                quality={quality}
                priority={priority}
                onLoad={handleLoad}
                onError={handleError}
                onClick={onClick}
                className={cn(
                    isLoading && "opacity-0",
                    "transition-opacity duration-300",
                    className
                )}
            />
        </div>
    );
}

/**
 * Thumbnail - Optimized small image for lists/grids
 * Uses very small sizes for thumbnails (150px width max)
 */
export function Thumbnail({
    src,
    alt,
    className,
    onClick,
    isSelected: _isSelected = false,
}: {
    src: string;
    alt: string;
    className?: string;
    onClick?: () => void;
    isSelected?: boolean;
}) {
    const [isLoading, setIsLoading] = useState(true);

    return (
        <div
            className={cn(
                "relative overflow-hidden cursor-pointer",
                className
            )}
            onClick={onClick}
        >
            {isLoading && (
                <div className="absolute inset-0 bg-muted animate-pulse" />
            )}
            { }
            <img
                src={src}
                alt={alt}
                loading="lazy"
                decoding="async"
                onLoad={() => setIsLoading(false)}
                className={cn(
                    "w-full h-full object-cover transition-all duration-300",
                    isLoading && "opacity-0 scale-105",
                    !isLoading && "opacity-100 scale-100"
                )}
                // Request smaller image from server if possible
                sizes="150px"
            />
        </div>
    );
}
