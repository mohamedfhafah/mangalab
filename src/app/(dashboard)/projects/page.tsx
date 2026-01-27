'use client';

import { useState, useEffect, useCallback } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Button, Card } from '@/components/ui';
import ProjectActions from '@/components/dashboard/ProjectActions';
import { Search, FolderPlus, Folder, Filter, FileText, BookOpen, Monitor, Languages, Check, Loader2, Users } from 'lucide-react';
import { cn } from '@/lib/utils';
import { createLogger } from '@/lib/utils/logger';
import { useTranslations, useLocale } from 'next-intl';

const logger = createLogger('projects-page');

// Tailwind variants for status badges
const statusVariants: Record<string, string> = {
    DRAFT: 'bg-zinc-800 text-zinc-400 border-zinc-700',
    PROCESSING: 'bg-primary/20 text-primary border-primary/50 animate-pulse shadow-[0_0_10px_rgba(124,58,237,0.3)]',
    COMPLETED: 'bg-green-500 text-white border-green-400 shadow-[0_0_15px_rgba(34,197,94,0.4)]',
    FAILED: 'bg-red-500/20 text-red-400 border-red-500/50',
};

// Language code to label mapping
const LANGUAGE_LABELS: Record<string, string> = {
    en: 'EN', es: 'ES', fr: 'FR', de: 'DE', ja: 'JP', ko: 'KR', zh: 'CN', ar: 'AR', pt: 'PT', ru: 'RU'
};

const formatTargetLang = (lang?: string) => {
    if (!lang) return '';
    return LANGUAGE_LABELS[lang] || (lang.length <= 5 ? lang.toUpperCase() : lang);
};

interface Project {
    id: string;
    name: string;
    status: string;
    pageCount: number;
    createdAt: string;
    updatedAt: string;
    firstPageUrl?: string;
    resolution?: string;
    targetLang?: string;
}

export default function ProjectsPage() {
    const t = useTranslations('projects');
    const tSeries = useTranslations('series');
    const locale = useLocale();
    const { status: authStatus } = useSession();
    const router = useRouter();
    const [projects, setProjects] = useState<Project[]>([]);
    const [loading, setLoading] = useState(true);
    const [filter, setFilter] = useState<string>('ALL');
    const [search, setSearch] = useState('');

    useEffect(() => {
        if (authStatus === 'unauthenticated') {
            router.push('/login');
        }
    }, [authStatus, router]);

    const fetchProjects = useCallback(async () => {
        try {
            const res = await fetch('/api/projects');
            if (res.ok) {
                const data = await res.json();
                setProjects(data.projects || []);
            }
        } catch (error) {
            logger.error('Failed to fetch projects', error);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchProjects();
    }, [fetchProjects]);

    const handleProjectDeleted = (projectId: string) => {
        setProjects(prev => prev.filter(p => p.id !== projectId));
    };

    const handleProjectRenamed = (projectId: string, newName: string) => {
        setProjects(prev => prev.map(p =>
            p.id === projectId ? { ...p, name: newName } : p
        ));
    };

    // Filter and search
    const filteredProjects = projects.filter(project => {
        const matchesFilter = filter === 'ALL' || project.status === filter;
        const matchesSearch = project.name.toLowerCase().includes(search.toLowerCase());
        return matchesFilter && matchesSearch;
    });

    // Status counts for filter badges
    const statusCounts = projects.reduce((acc, p) => {
        acc[p.status] = (acc[p.status] || 0) + 1;
        return acc;
    }, {} as Record<string, number>);

    if (loading) {
        return (
            <div className="min-h-screen pt-24 pb-12 flex items-center justify-center">
                <div className="flex flex-col items-center gap-4">
                    <Loader2 className="w-8 h-8 text-primary animate-spin" />
                    <p className="text-muted-foreground font-medium">{t('loading')}</p>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen pt-24 pb-12 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-8">
            {/* Header */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 border-b border-border pb-8">
                <div className="space-y-2">
                    <h1 className="text-4xl font-bold font-display bg-gradient-to-r from-foreground to-foreground/60 bg-clip-text text-transparent">
                        {t('title')}
                    </h1>
                    <p className="text-muted-foreground text-lg max-w-xl">
                        {t('subtitle')}
                    </p>
                </div>
                <div className="flex items-center gap-3">
                    <Link href="/series">
                        <Button variant="outline" size="lg" icon={Users}>
                            {tSeries('manageButton')}
                        </Button>
                    </Link>
                    <Link href="/projects/new">
                        <Button variant="cosmic" size="lg" icon={FolderPlus}>
                            {t('createNew')}
                        </Button>
                    </Link>
                </div>
            </div>

            {/* Filters and Search */}
            {projects.length > 0 && (
                <div className="flex flex-col lg:flex-row justify-between gap-6">
                    {/* Filters */}
                    <div className="flex flex-wrap gap-2 items-center">
                        <Filter className="w-4 h-4 text-muted-foreground mr-2" />
                        <button
                            className={cn(
                                "px-4 py-2 rounded-full text-sm font-medium transition-all duration-300 border",
                                filter === 'ALL'
                                    ? "bg-primary/20 text-primary border-primary/30 shadow-[0_0_15px_rgba(124,58,237,0.3)]"
                                    : "bg-muted text-muted-foreground border-border hover:border-primary/50 hover:text-foreground"
                            )}
                            onClick={() => setFilter('ALL')}
                        >
                            {t('filters.all')} ({projects.length})
                        </button>
                        {Object.entries(statusCounts).map(([status, count]) => (
                            <button
                                key={status}
                                className={cn(
                                    "px-4 py-2 rounded-full text-sm font-medium transition-all duration-300 border",
                                    filter === status
                                        ? "bg-primary/20 text-primary border-primary/30 shadow-[0_0_15px_rgba(124,58,237,0.3)]"
                                        : "bg-muted text-muted-foreground border-border hover:border-primary/50 hover:text-foreground"
                                )}
                                onClick={() => setFilter(status)}
                            >
                                {t(`status.${status}`)} ({count})
                            </button>
                        ))}
                    </div>

                    {/* Search */}
                    <div className="relative w-full lg:w-96">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                        <input
                            type="text"
                            placeholder={t('search')}
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="w-full pl-10 pr-4 py-2.5 bg-input border border-border rounded-xl text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-transparent transition-all placeholder:text-muted-foreground/50"
                        />
                    </div>
                </div>
            )}

            {/* Content Grid */}
            {filteredProjects.length === 0 ? (
                <div className="flex flex-col items-center justify-center min-h-[400px] text-center p-8 border border-dashed border-border rounded-3xl bg-card/50">
                    <div className="w-20 h-20 bg-muted rounded-full flex items-center justify-center mb-6 ring-4 ring-muted/50">
                        <Folder className="w-10 h-10 text-muted-foreground" />
                    </div>
                    <h2 className="text-2xl font-bold mb-2 text-foreground">
                        {projects.length === 0 ? t('noProjects') : t('noResults')}
                    </h2>
                    <p className="text-muted-foreground max-w-md mb-8">
                        {projects.length === 0
                            ? t('noProjectsDesc')
                            : t('noResultsDesc')
                        }
                    </p>
                    {projects.length === 0 && (
                        <Link href="/projects/new">
                            <Button variant="cosmic" icon={FolderPlus}>{t('createNew')}</Button>
                        </Link>
                    )}
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                    {filteredProjects.map((project) => (
                        <div key={project.id} className="group relative">
                            <Card variant="glass" className="h-full overflow-hidden hover:ring-2 hover:ring-primary/50 transition-all duration-300 group-hover:-translate-y-1 bg-card/60 border-border">
                                {/* Clickable card area */}
                                <div
                                    className="block h-full cursor-pointer"
                                    onClick={() => router.push(`/projects/${project.id}`)}
                                >
                                    {/* Thumbnail */}
                                    <div className="relative aspect-[2/3] w-full bg-muted overflow-hidden border-b border-border">
                                        {project.firstPageUrl ? (
                                            <img
                                                src={project.firstPageUrl}
                                                alt={project.name}
                                                className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                                            />
                                        ) : (
                                            <div className="w-full h-full flex flex-col items-center justify-center text-muted-foreground/30">
                                                <FileText className="w-12 h-12 mb-2" />
                                                <span className="text-xs font-mono">NO PREVIEW</span>
                                            </div>
                                        )}

                                        {/* Overlay Gradient */}
                                        <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/80 to-transparent opacity-60" />

                                        {/* Status Badge */}
                                        <div className="absolute top-3 left-3">
                                            <span className={cn(
                                                "px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider backdrop-blur-md border shadow-lg flex items-center gap-1",
                                                statusVariants[project.status] || statusVariants['DRAFT']
                                            )}>
                                                {project.status === 'COMPLETED' && <Check size={10} strokeWidth={3} />}
                                                {t(`status.${project.status}`)}
                                            </span>
                                        </div>

                                        {/* Resolution & Language badges */}
                                        <div className="absolute bottom-3 left-3 flex gap-1.5">
                                            {project.resolution && (
                                                <span className="flex items-center gap-1 px-2 py-0.5 bg-black/60 backdrop-blur-sm text-white text-[9px] font-bold uppercase rounded border border-white/10">
                                                    <Monitor size={10} />
                                                    {project.resolution.replace('_', '+')}
                                                </span>
                                            )}
                                            {project.targetLang && (
                                                <span className="flex items-center gap-1 px-2 py-0.5 bg-black/60 backdrop-blur-sm text-white text-[9px] font-bold uppercase rounded border border-white/10">
                                                    <Languages size={10} />
                                                    {formatTargetLang(project.targetLang)}
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    {/* Info */}
                                    <div className="p-5 space-y-3">
                                        <div>
                                            <h3 className="font-bold text-lg leading-tight line-clamp-1 group-hover:text-primary transition-colors text-foreground">
                                                {project.name}
                                            </h3>
                                            <p className="text-xs text-muted-foreground mt-1">
                                                {t('lastModified', { date: new Date(project.updatedAt).toLocaleDateString(locale === 'fr' ? 'fr-FR' : 'en-US') })}
                                            </p>
                                        </div>

                                        <div className="flex items-center justify-between pt-2 border-t border-border/50">
                                            <span className="text-xs font-medium text-muted-foreground bg-muted px-2 py-1 rounded-md">
                                                {t('pages', { count: project.pageCount })}
                                            </span>

                                            {/* Read button for completed projects */}
                                            {project.status === 'COMPLETED' && (
                                                <button
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        router.push(`/read/${project.id}`);
                                                    }}
                                                    className="flex items-center gap-1.5 px-3 py-1.5 bg-green-500/20 hover:bg-green-500/30 text-green-400 text-xs font-medium rounded-lg transition-all hover:scale-105 border border-green-500/30"
                                                >
                                                    <BookOpen size={14} />
                                                    {t('read')}
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {/* Actions */}
                                <div className="absolute top-3 right-3 z-10">
                                    <ProjectActions
                                        project={project}
                                        onDeleted={handleProjectDeleted}
                                        onRenamed={handleProjectRenamed}
                                    />
                                </div>
                            </Card>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
