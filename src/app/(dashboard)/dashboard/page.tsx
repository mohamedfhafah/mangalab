import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/db/prisma';
import { Button, Card } from '@/components/ui';
import { ProcessingQueue } from '@/components/dashboard/ProcessingQueue';
import { UsageStats } from '@/components/dashboard/UsageStats';
import { cn } from '@/lib/utils';
import {
    Zap,
    BarChart3,
    Library,
    Palette,
    Globe,
    Wand2,
    Plus,
    ArrowRight,
    FileImage,
    Sparkles
} from 'lucide-react';

export default async function DashboardPage() {
    const t = await getTranslations('dashboard');
    const tp = await getTranslations('projects');
    const tpr = await getTranslations('pricing');
    const session = await auth();

    if (!session) {
        redirect('/login');
    }

    // Fetch fresh user billing info plus projects for stats and recent projects
    const [user, projectCount, recentProjects] = await Promise.all([
        prisma.user.findUnique({
            where: { id: session.user.id },
            select: {
                name: true,
                plan: true,
                credits: true,
                isUnlimited: true,
            },
        }),
        prisma.project.count({
            where: { userId: session.user.id },
        }),
        prisma.project.findMany({
            where: { userId: session.user.id },
            orderBy: { updatedAt: 'desc' },
            take: 3,
            include: {
                _count: {
                    select: { pages: true },
                },
                pages: {
                    take: 1,
                    orderBy: { pageNumber: 'asc' },
                    select: { originalUrl: true },
                },
            },
        }),
    ]);

    const userName = (user?.name || session.user.name || 'Friend').split(' ')[0];
    const planId = (user?.plan || session.user.plan || 'FREE').toLowerCase();

    return (
        <div className="pt-24 pb-12 px-4 md:px-6 max-w-7xl mx-auto space-y-12 animate-in fade-in slide-in-from-bottom-4 duration-500">
            {/* Welcome Section */}
            <div className="flex flex-col md:flex-row items-start md:items-end justify-between gap-6">
                <div className="space-y-2">
                    <h1 className="text-4xl font-bold font-display bg-clip-text text-transparent bg-gradient-to-r from-foreground to-foreground/60 flex items-center gap-3">
                        {t('welcome', { name: userName })}
                        <Sparkles className="text-amber-400 animate-pulse" size={32} />
                    </h1>
                    <p className="text-muted-foreground text-lg">{t('ready')}</p>
                </div>
                <Link href="/projects/new">
                    <Button variant="cosmic" size="lg" className="shadow-lg shadow-primary/20">
                        <Plus size={20} className="mr-2" />
                        {t('newProject')}
                    </Button>
                </Link>
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <Link href="/profile">
                    <Card className="flex items-center gap-6 p-6 hover:-translate-y-1 hover:border-amber-500/50 hover:shadow-[0_0_20px_rgba(245,158,11,0.1)] transition-all cursor-pointer group h-full bg-card border-border">
                        <div className="w-16 h-16 rounded-2xl bg-amber-500/10 flex items-center justify-center border border-amber-500/20 group-hover:bg-amber-500/20 transition-colors shrink-0">
                            <Zap size={32} className="text-amber-500" />
                        </div>
                        <div>
                            <span className="block text-3xl font-bold font-heading text-foreground">
                                {(user?.isUnlimited ?? session.user.isUnlimited) ? '∞' : user?.credits ?? session.user.credits}
                            </span>
                            <span className="text-sm text-muted-foreground font-medium uppercase tracking-wider">{t('stats.creditsRemaining')}</span>
                        </div>
                    </Card>
                </Link>

                <Link href="/pricing">
                    <Card className="flex items-center gap-6 p-6 hover:-translate-y-1 hover:border-blue-500/50 hover:shadow-[0_0_20px_rgba(59,130,246,0.1)] transition-all cursor-pointer group h-full bg-card border-border">
                        <div className="w-16 h-16 rounded-2xl bg-blue-500/10 flex items-center justify-center border border-blue-500/20 group-hover:bg-blue-500/20 transition-colors shrink-0">
                            <BarChart3 size={32} className="text-blue-500" />
                        </div>
                        <div>
                            <span className="block text-3xl font-bold font-heading capitalize text-foreground">
                                {tpr(`tiers.${planId}.name`)}
                            </span>
                            <span className="text-sm text-muted-foreground font-medium uppercase tracking-wider">{t('stats.currentPlan')}</span>
                        </div>
                    </Card>
                </Link>

                <Link href="/projects">
                    <Card className="flex items-center gap-6 p-6 hover:-translate-y-1 hover:border-violet-500/50 hover:shadow-[0_0_20px_rgba(139,92,246,0.1)] transition-all cursor-pointer group h-full bg-card border-border">
                        <div className="w-16 h-16 rounded-2xl bg-violet-500/10 flex items-center justify-center border border-violet-500/20 group-hover:bg-violet-500/20 transition-colors shrink-0">
                            <Library size={32} className="text-violet-500" />
                        </div>
                        <div>
                            <span className="block text-3xl font-bold font-heading text-foreground">{projectCount}</span>
                            <span className="text-sm text-muted-foreground font-medium uppercase tracking-wider">{t('stats.projects')}</span>
                        </div>
                    </Card>
                </Link>
            </div>

            {/* Quick Actions */}
            <section>
                <div className="flex items-center gap-3 mb-8">
                    <div className="h-8 w-1.5 rounded-full bg-gradient-to-b from-violet-500 to-cyan-500 shadow-[0_0_10px_rgba(139,92,246,0.5)]" />
                    <h2 className="text-2xl font-bold tracking-tight text-foreground">{t('quickActions.title')}</h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <Link href="/projects/new">
                        <Card variant="glass" className="p-8 h-full hover:border-pink-500/50 hover:shadow-[0_0_30px_rgba(236,72,153,0.15)] transition-all group flex flex-col items-start gap-4 bg-card/60 backdrop-blur-md border-border">
                            <div className="p-4 rounded-2xl bg-pink-500/10 text-pink-500 border border-pink-500/20 group-hover:scale-110 group-hover:bg-pink-500/20 transition-all duration-300">
                                <Palette size={32} />
                            </div>
                            <div>
                                <h3 className="text-xl font-bold mb-2 group-hover:text-pink-500 transition-colors text-foreground">{t('quickActions.colorizeManga')}</h3>
                                <p className="text-sm text-muted-foreground leading-relaxed">{t('quickActions.colorizeMangaDesc')}</p>
                            </div>
                        </Card>
                    </Link>

                    <Link href="/projects/new">
                        <Card variant="glass" className="p-8 h-full hover:border-cyan-500/50 hover:shadow-[0_0_30px_rgba(6,182,212,0.15)] transition-all group flex flex-col items-start gap-4 bg-card/60 backdrop-blur-md border-border">
                            <div className="p-4 rounded-2xl bg-cyan-500/10 text-cyan-500 border border-cyan-500/20 group-hover:scale-110 group-hover:bg-cyan-500/20 transition-all duration-300">
                                <Globe size={32} />
                            </div>
                            <div>
                                <h3 className="text-xl font-bold mb-2 group-hover:text-cyan-500 transition-colors text-foreground">{t('quickActions.translateManga')}</h3>
                                <p className="text-sm text-muted-foreground leading-relaxed">{t('quickActions.translateMangaDesc')}</p>
                            </div>
                        </Card>
                    </Link>

                    <Link href="/projects/new">
                        <Card variant="glass" className="p-8 h-full hover:border-violet-500/50 hover:shadow-[0_0_30px_rgba(139,92,246,0.15)] transition-all group flex flex-col items-start gap-4 bg-card/60 backdrop-blur-md border-border">
                            <div className="p-4 rounded-2xl bg-violet-500/10 text-violet-500 border border-violet-500/20 group-hover:scale-110 group-hover:bg-violet-500/20 transition-all duration-300">
                                <Wand2 size={32} />
                            </div>
                            <div>
                                <h3 className="text-xl font-bold mb-2 group-hover:text-violet-500 transition-colors text-foreground">{t('quickActions.colorizeTranslate')}</h3>
                                <p className="text-sm text-muted-foreground leading-relaxed">{t('quickActions.colorizeTranslateDesc')}</p>
                            </div>
                        </Card>
                    </Link>
                </div>
            </section>

            {/* Processing Queue & Usage Stats */}
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <ProcessingQueue />
                <UsageStats />
            </section>

            {/* Recent Projects */}
            <section>
                <div className="flex items-center justify-between mb-8">
                    <div className="flex items-center gap-3">
                        <div className="h-8 w-1.5 rounded-full bg-gradient-to-b from-blue-500 to-indigo-500 shadow-[0_0_10px_rgba(59,130,246,0.5)]" />
                        <h2 className="text-2xl font-bold tracking-tight text-foreground">{t('recentProjects.title')}</h2>
                    </div>
                    {projectCount > 3 && (
                        <Link href="/projects" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors flex items-center gap-2 group px-4 py-2 rounded-full hover:bg-muted/50">
                            {t('recentProjects.viewAll')} <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" />
                        </Link>
                    )}
                </div>

                {recentProjects.length === 0 ? (
                    <div className="flex flex-col items-center justify-center p-20 border border-dashed border-border rounded-3xl bg-card/50 text-center">
                        <div className="p-6 bg-muted rounded-full mb-6 text-muted-foreground ring-1 ring-border">
                            <Library size={48} />
                        </div>
                        <h3 className="text-xl font-bold mb-2 text-foreground">{t('recentProjects.noProjects')}</h3>
                        <p className="text-muted-foreground mb-8 max-w-sm mx-auto">{t('recentProjects.noProjectsDesc')}</p>
                        <Link href="/projects/new">
                            <Button variant="cosmic">{t('recentProjects.createFirst')}</Button>
                        </Link>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {recentProjects.map((project) => (
                            <Link
                                key={project.id}
                                href={`/projects/${project.id}`}
                                className="group block h-full"
                            >
                                <Card className="p-5 flex gap-5 hover:border-primary/50 hover:ring-1 hover:ring-primary/50 transition-all duration-300 h-full bg-card/60 backdrop-blur-sm border-border">
                                    <div className="w-[80px] aspect-[2/3] bg-muted rounded-lg overflow-hidden flex items-center justify-center shrink-0 shadow-lg border border-border/50 relative group-hover:scale-105 transition-transform duration-300">
                                        {project.pages[0]?.originalUrl ? (
                                            <img src={project.pages[0].originalUrl} alt={project.name} className="w-full h-full object-cover" />
                                        ) : (
                                            <FileImage size={24} className="text-muted-foreground" />
                                        )}
                                        {/* Overlay */}
                                        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 dark:group-hover:bg-black/20 transition-colors" />
                                    </div>

                                    <div className="flex flex-col flex-1 min-w-0 py-1">
                                        <div className="flex-1">
                                            <h4 className="font-bold text-lg truncate mb-1 text-foreground group-hover:text-primary transition-colors">{project.name}</h4>
                                            <p className="text-xs text-muted-foreground mb-4 font-mono">{tp('pages', { count: project._count.pages })}</p>
                                        </div>

                                        <span className={cn(
                                            "inline-flex items-center px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider w-fit border",
                                            project.status === 'COMPLETED' ? "bg-green-500/10 text-green-500 border-green-500/20 shadow-[0_0_10px_rgba(34,197,94,0.1)]" :
                                                project.status === 'FAILED' ? "bg-red-500/10 text-red-500 border-red-500/20" :
                                                    project.status === 'PROCESSING' || project.status === 'ANALYZING' ? "bg-blue-500/10 text-blue-500 border-blue-500/20 animate-pulse" :
                                                        "bg-muted text-muted-foreground border-border"
                                        )}>
                                            {tp(`status.${project.status}`)}
                                        </span>
                                    </div>
                                </Card>
                            </Link>
                        ))}
                    </div>
                )}
            </section>
        </div>
    );
}
