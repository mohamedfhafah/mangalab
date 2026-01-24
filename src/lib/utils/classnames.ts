import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

// Combine class names
export function cn(...inputs: ClassValue[]): string {
    return twMerge(clsx(inputs));
}
