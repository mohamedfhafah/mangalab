'use client';

import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, AlertTriangle, Info, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui';

interface ConfirmModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: () => void;
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    variant?: 'danger' | 'warning' | 'info';
    isLoading?: boolean;
}

export default function ConfirmModal({
    isOpen,
    onClose,
    onConfirm,
    title,
    message,
    confirmText = 'Confirm',
    cancelText = 'Cancel',
    variant = 'danger',
    isLoading = false,
}: ConfirmModalProps) {
    const modalRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleEscape = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && isOpen && !isLoading) {
                onClose();
            }
        };
        document.addEventListener('keydown', handleEscape);
        return () => document.removeEventListener('keydown', handleEscape);
    }, [isOpen, isLoading, onClose]);

    useEffect(() => {
        if (isOpen) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = '';
        }
        return () => { document.body.style.overflow = ''; };
    }, [isOpen]);

    if (!isOpen) return null;

    const modalContent = (
        <div
            className="fixed inset-0 z-[9999] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200"
            onClick={!isLoading ? onClose : undefined}
        >
            <div
                ref={modalRef}
                className={cn(
                    "bg-zinc-950 border w-full max-w-md rounded-xl shadow-2xl overflow-hidden scale-100 animate-in zoom-in-95 duration-200",
                    variant === 'danger' ? "border-red-500/20" :
                        variant === 'warning' ? "border-yellow-500/20" :
                            "border-blue-500/20"
                )}
                onClick={(e) => e.stopPropagation()}
            >
                <div className="p-6">
                    <div className="flex items-start gap-4">
                        <div className={cn(
                            "flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center",
                            variant === 'danger' ? "bg-red-500/10 text-red-500" :
                                variant === 'warning' ? "bg-yellow-500/10 text-yellow-500" :
                                    "bg-blue-500/10 text-blue-500"
                        )}>
                            {variant === 'danger' && <AlertCircle size={20} />}
                            {variant === 'warning' && <AlertTriangle size={20} />}
                            {variant === 'info' && <Info size={20} />}
                        </div>
                        <div className="space-y-2 flex-1">
                            <h3 className="text-xl font-bold font-display">{title}</h3>
                            <p className="text-muted-foreground text-sm leading-relaxed">{message}</p>
                        </div>
                    </div>
                </div>

                <div className="flex items-center justify-end gap-3 p-4 bg-white/5 border-t border-white/5">
                    <Button
                        variant="ghost"
                        onClick={onClose}
                        disabled={isLoading}
                        size="sm"
                    >
                        {cancelText}
                    </Button>
                    <Button
                        variant={variant === 'danger' ? 'destructive' : variant === 'warning' ? 'secondary' : 'primary'}
                        onClick={onConfirm}
                        isLoading={isLoading}
                        size="sm"
                    >
                        {confirmText}
                    </Button>
                </div>
            </div>
        </div>
    );

    // Check if document is available (client-side)
    if (typeof document === 'undefined') return null;

    return createPortal(modalContent, document.body);
}
