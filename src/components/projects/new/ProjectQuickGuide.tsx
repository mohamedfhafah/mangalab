'use client';

import { Card } from '@/components/ui';
import { cn } from '@/lib/utils';
import { Eye, Sparkles, Users } from 'lucide-react';
import { useTranslations } from 'next-intl';

const guideSteps = [
    {
        key: 'profiles',
        icon: Users,
        tone: 'primary',
    },
    {
        key: 'preview',
        icon: Eye,
        tone: 'secondary',
    },
    {
        key: 'process',
        icon: Sparkles,
        tone: 'accent',
    },
] as const;

const toneStyles = {
    primary: 'bg-primary/10 text-primary border-primary/20',
    secondary: 'bg-secondary/10 text-secondary border-secondary/20',
    accent: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
};

export function ProjectQuickGuide() {
    const t = useTranslations('projects.new.guide');

    return (
        <Card variant="glass" className="p-6 mb-8 bg-card/50 border-border/60">
            <div className="space-y-1">
                <h2 className="text-lg font-semibold text-foreground">{t('title')}</h2>
                <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
            </div>

            <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-4">
                {guideSteps.map((step) => {
                    const Icon = step.icon;
                    return (
                        <div
                            key={step.key}
                            className="flex items-start gap-3 rounded-xl border border-border/60 bg-muted/40 p-3"
                        >
                            <div className={cn("h-10 w-10 rounded-lg flex items-center justify-center border", toneStyles[step.tone])}>
                                <Icon size={18} />
                            </div>
                            <div className="space-y-1">
                                <p className="text-sm font-semibold text-foreground">{t(`steps.${step.key}.title`)}</p>
                                <p className="text-xs text-muted-foreground">{t(`steps.${step.key}.desc`)}</p>
                            </div>
                        </div>
                    );
                })}
            </div>
        </Card>
    );
}

export default ProjectQuickGuide;
