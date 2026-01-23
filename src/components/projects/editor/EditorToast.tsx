"use client";

import { AlertTriangle, Check, Zap } from 'lucide-react';
import { cn } from '@/lib/utils';

interface EditorToastProps {
    toast: { message: string; type: 'success' | 'error' | 'info' } | null;
}

export function EditorToast({ toast }: EditorToastProps) {
    if (!toast) return null;

    return (
        <div className={cn(
            "fixed bottom-8 right-8 z-50 px-4 py-3 rounded-xl shadow-lg border flex items-center gap-3 animate-in slide-in-from-bottom-5 duration-300",
            toast.type === 'success' ? "bg-green-500/10 border-green-500/20 text-green-400" :
                toast.type === 'error' ? "bg-red-500/10 border-red-500/20 text-red-400" :
                    "bg-zinc-800 border-zinc-700 text-white"
        )}>
            {toast.type === 'success' ? <Check size={16} /> : toast.type === 'error' ? <AlertTriangle size={16} /> : <Zap size={16} />}
            <span className="font-medium text-sm">{toast.message}</span>
        </div>
    );
}
