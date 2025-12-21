'use client';

import Link from 'next/link';
import { Github, Twitter, Heart, Sparkles } from 'lucide-react';

export function Footer() {
    return (
        <footer className="border-t border-border py-12 mt-20 bg-muted/20 text-muted-foreground">
            <div className="container flex flex-wrap items-center justify-between gap-8 mx-auto px-4 md:px-6 max-w-7xl">
                <div className="flex flex-col gap-2">
                    <div className="flex items-center gap-2 text-xl font-bold text-foreground">
                        <Sparkles size={20} className="text-primary fill-primary/20" />
                        MangaLab
                    </div>
                    <p className="text-sm max-w-xs">
                        Transform black & white manga into vibrant color masterpieces with the power of AI.
                    </p>
                </div>

                <div className="flex gap-6 items-center">
                    <Link href="#" className="hover:text-primary transition-colors">
                        <Twitter size={20} />
                    </Link>
                    <Link href="#" className="hover:text-primary transition-colors">
                        <Github size={20} />
                    </Link>
                </div>

                <div className="flex gap-4 text-sm">
                    <Link href="/privacy" className="hover:text-primary transition-colors">
                        Privacy Policy
                    </Link>
                    <Link href="/terms" className="hover:text-primary transition-colors">
                        Terms of Service
                    </Link>
                </div>

                <div className="text-sm flex items-center gap-1.5 opacity-80">
                    Made with <Heart size={14} fill="currentColor" className="text-red-500 animate-pulse" /> by MangaLab Team
                </div>
            </div>
        </footer>
    );
}
