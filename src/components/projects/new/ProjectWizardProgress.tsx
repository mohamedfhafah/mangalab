'use client';

import { Check, Users } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useTranslations } from 'next-intl';

interface ProjectWizardProgressProps {
    step: number;
}

export function ProjectWizardProgress({ step }: ProjectWizardProgressProps) {
    const t = useTranslations('projects.new.steps');

    return (
        <div className="flex items-center justify-between mb-12 max-w-3xl mx-auto relative">
            {/* Step 1: Upload */}
            <div className={cn("flex flex-col items-center gap-2 z-10", step >= 1 ? "text-primary" : "text-zinc-500")}>
                <div className={cn(
                    "w-10 h-10 rounded-full flex items-center justify-center border-2 bg-background transition-colors duration-300",
                    step >= 1 ? "border-primary text-primary shadow-[0_0_15px_rgba(124,58,237,0.4)]" : "border-border bg-muted"
                )}>
                    {step > 1 ? <Check size={20} /> : <span className="font-bold">1</span>}
                </div>
                <span className="text-xs font-bold tracking-wider uppercase">{t('upload')}</span>
            </div>

            {/* Bridge 1-2 */}
            <div className={cn("flex-1 h-0.5 mx-2", step > 1 ? "bg-primary" : "bg-border")} />

            {/* Step 2: Settings */}
            <div className={cn("flex flex-col items-center gap-2 z-10", step >= 2 ? "text-primary" : "text-muted-foreground")}>
                <div className={cn(
                    "w-10 h-10 rounded-full flex items-center justify-center border-2 bg-background transition-colors duration-300",
                    step >= 2 ? "border-primary text-primary shadow-[0_0_15px_rgba(124,58,237,0.4)]" : "border-border bg-muted"
                )}>
                    {step > 2 ? <Check size={20} /> : <span className="font-bold">2</span>}
                </div>
                <span className="text-xs font-bold tracking-wider uppercase">{t('settings')}</span>
            </div>

            {/* Bridge 2-3 */}
            <div className={cn("flex-1 h-0.5 mx-2", step > 2 ? "bg-primary" : "bg-border")} />

            {/* Step 3: Characters */}
            <div className={cn("flex flex-col items-center gap-2 z-10", step >= 3 ? "text-primary" : "text-muted-foreground")}>
                <div className={cn(
                    "w-10 h-10 rounded-full flex items-center justify-center border-2 bg-background transition-colors duration-300",
                    step >= 3 ? "border-primary text-primary shadow-[0_0_15px_rgba(124,58,237,0.4)]" : "border-border bg-muted"
                )}>
                    {step > 3 ? <Check size={20} /> : <Users size={18} />}
                </div>
                <span className="text-xs font-bold tracking-wider uppercase">{step === 3 ? t('characters') : 'Colors'}</span>
            </div>

            {/* Bridge 3-4 */}
            <div className={cn("flex-1 h-0.5 mx-2", step > 3 ? "bg-primary" : "bg-border")} />

            {/* Step 4: Review */}
            <div className={cn("flex flex-col items-center gap-2 z-10", step >= 4 ? "text-primary" : "text-muted-foreground")}>
                <div className={cn(
                    "w-10 h-10 rounded-full flex items-center justify-center border-2 bg-background transition-colors duration-300",
                    step >= 4 ? "border-primary text-primary shadow-[0_0_15px_rgba(124,58,237,0.4)]" : "border-border bg-muted"
                )}>
                    <span className="font-bold">4</span>
                </div>
                <span className="text-xs font-bold tracking-wider uppercase">{t('review')}</span>
            </div>
        </div>
    );
}
