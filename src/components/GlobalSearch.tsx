'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Search, Command, Loader2, FileImage, Users, X, ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { motion, AnimatePresence } from 'framer-motion';

interface SearchResult {
    type: 'project' | 'character';
    id: string;
    title: string;
    subtitle?: string;
    image?: string;
    href: string;
}

export function GlobalSearch() {
    const t = useTranslations('header.search');
    const router = useRouter();
    const containerRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const [isExpanded, setIsExpanded] = useState(false);
    const [query, setQuery] = useState('');
    const [results, setResults] = useState<SearchResult[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [selectedIndex, setSelectedIndex] = useState(0);

    // Keyboard shortcut ⌘K
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
                e.preventDefault();
                setIsExpanded(true);
                setTimeout(() => inputRef.current?.focus(), 50);
            }
            if (e.key === 'Escape') {
                setIsExpanded(false);
                setQuery('');
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, []);

    // Focus input when expanded
    useEffect(() => {
        if (isExpanded) {
            inputRef.current?.focus();
        } else {
            setQuery('');
            setResults([]);
        }
    }, [isExpanded]);

    // Close on click outside
    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
                setIsExpanded(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    // Debounced search
    useEffect(() => {
        if (!query || query.length < 2) {
            setResults([]);
            return;
        }

        setIsLoading(true);
        const timeoutId = setTimeout(async () => {
            try {
                const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
                const data = await res.json();
                setResults(data.results || []);
                setSelectedIndex(0);
            } catch {
                setResults([]);
            } finally {
                setIsLoading(false);
            }
        }, 300);

        return () => clearTimeout(timeoutId);
    }, [query]);

    const handleKeyDown = useCallback(
        (e: React.KeyboardEvent) => {
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIndex((i) => Math.min(i + 1, results.length - 1));
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIndex((i) => Math.max(i - 1, 0));
            } else if (e.key === 'Enter' && results[selectedIndex]) {
                e.preventDefault();
                router.push(results[selectedIndex].href);
                setIsExpanded(false);
            } else if (e.key === 'Escape') {
                setIsExpanded(false);
            }
        },
        [results, selectedIndex, router]
    );

    const typeIcon = (type: string) => {
        switch (type) {
            case 'project': return <FileImage size={14} className="text-violet-400" />;
            case 'character': return <Users size={14} className="text-pink-400" />;
            default: return null;
        }
    };

    return (
        <div ref={containerRef} className="relative flex items-center justify-end">
            <motion.div
                initial={false}
                animate={{
                    width: isExpanded ? 280 : 36,
                    backgroundColor: isExpanded ? 'var(--background)' : 'transparent'
                }}
                className={cn(
                    "flex items-center h-9 rounded-full border border-border transition-all duration-300 overflow-hidden",
                    isExpanded ? "border-primary/50 ring-2 ring-primary/10 shadow-lg" : "border-transparent hover:bg-accent/50 group"
                )}
            >
                <button
                    onClick={() => setIsExpanded(!isExpanded)}
                    className={cn(
                        "flex items-center justify-center w-9 h-9 shrink-0 transition-colors",
                        isExpanded ? "text-primary" : "text-muted-foreground group-hover:text-foreground"
                    )}
                >
                    <Search size={18} />
                </button>

                <AnimatePresence>
                    {isExpanded && (
                        <motion.div
                            initial={{ opacity: 0, x: 10 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: 10 }}
                            className="flex-1 flex items-center pr-3 overflow-hidden"
                        >
                            <input
                                ref={inputRef}
                                type="text"
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                onKeyDown={handleKeyDown}
                                placeholder={t('placeholder')}
                                className="flex-1 bg-transparent border-none outline-none text-sm placeholder:text-muted-foreground"
                            />
                            {isLoading ? (
                                <Loader2 size={14} className="animate-spin text-muted-foreground" />
                            ) : query && (
                                <button onClick={() => setQuery('')} className="text-muted-foreground hover:text-foreground">
                                    <X size={14} />
                                </button>
                            )}
                        </motion.div>
                    )}
                </AnimatePresence>
            </motion.div>

            {/* Results Dropdown */}
            <AnimatePresence>
                {isExpanded && (query.length >= 2 || results.length > 0) && (
                    <motion.div
                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 10, scale: 0.95 }}
                        className="absolute right-0 top-full mt-2 w-80 bg-card/95 backdrop-blur-xl border border-border/50 shadow-2xl rounded-2xl overflow-hidden z-[60]"
                    >
                        <div className="p-2 max-h-[400px] overflow-y-auto">
                            {isLoading && results.length === 0 ? (
                                <div className="py-8 text-center text-muted-foreground text-sm flex flex-col items-center gap-2">
                                    <Loader2 size={20} className="animate-spin text-primary" />
                                    <span>Searching...</span>
                                </div>
                            ) : results.length === 0 ? (
                                <div className="py-8 text-center text-muted-foreground text-sm">
                                    {t('noResults')}
                                </div>
                            ) : (
                                results.map((result, idx) => (
                                    <button
                                        key={`${result.type}-${result.id}`}
                                        onClick={() => {
                                            router.push(result.href);
                                            setIsExpanded(false);
                                        }}
                                        onMouseEnter={() => setSelectedIndex(idx)}
                                        className={cn(
                                            'w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left transition-all',
                                            idx === selectedIndex
                                                ? 'bg-primary/10 border border-primary/20'
                                                : 'hover:bg-muted/50 border border-transparent'
                                        )}
                                    >
                                        <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-muted shrink-0 overflow-hidden">
                                            {result.image ? (
                                                <img src={result.image} alt="" className="w-full h-full object-cover" />
                                            ) : (
                                                typeIcon(result.type)
                                            )}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className="font-medium text-sm text-foreground truncate">{result.title}</p>
                                            {result.subtitle && (
                                                <p className="text-[10px] text-muted-foreground truncate leading-tight">{result.subtitle}</p>
                                            )}
                                        </div>
                                        <ArrowRight
                                            size={12}
                                            className={cn(
                                                'transition-all',
                                                idx === selectedIndex ? 'opacity-100 translate-x-0 text-primary' : 'opacity-0 -translate-x-2'
                                            )}
                                        />
                                    </button>
                                ))
                            )}
                        </div>

                        {/* Footer Hints */}
                        {results.length > 0 && (
                            <div className="px-4 py-2 border-t border-border/50 bg-muted/30 flex items-center justify-between text-[10px] text-muted-foreground">
                                <div className="flex items-center gap-2">
                                    <kbd className="px-1 rounded bg-background border border-border">↑↓</kbd>
                                    <span>Navigate</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <kbd className="px-1 rounded bg-background border border-border">↵</kbd>
                                    <span>Select</span>
                                </div>
                            </div>
                        )}
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
