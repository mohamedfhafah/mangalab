'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useSession } from 'next-auth/react';

export function CTA() {
    const { data: session } = useSession();
    const ctaHref = session ? '/projects/new' : '/register';

    return (
        <section className="py-24">
            <div className="container px-4 md:px-6 mx-auto max-w-7xl">
                <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    whileInView={{ opacity: 1, scale: 1 }}
                    viewport={{ once: true }}
                    className="relative overflow-hidden rounded-[2.5rem] bg-gradient-to-br from-slate-50 to-cyan-50 border border-white/10 p-10 md:p-20 text-center shadow-[0_0_50px_rgba(139,92,246,0.15)] dark:from-[#1a1033] dark:to-[#0a1f29]"
                >
                    {/* Background decorations */}
                    <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none">
                        <div className="absolute top-[-50%] left-[-20%] w-[80%] h-[80%] bg-violet-600/20 blur-[120px] rounded-full mix-blend-screen" />
                        <div className="absolute bottom-[-50%] right-[-20%] w-[80%] h-[80%] bg-cyan-500/10 blur-[120px] rounded-full mix-blend-screen" />
                    </div>

                    <div className="relative z-10 max-w-2xl mx-auto flex flex-col items-center">
                        <h2 className="text-4xl md:text-6xl font-bold mb-6 text-slate-900 dark:text-white">
                            Ready to see the magic?
                        </h2>
                        <p className="text-lg md:text-xl text-slate-600 mb-10 dark:text-slate-300">
                            {session
                                ? 'Create a new project and transform your manga today!'
                                : 'Join thousands of manga fans and creators. Start transforming your library today with 3 free credits.'}
                        </p>
                        <Link href={ctaHref}>
                            <Button variant="cosmic" size="xl" className="group">
                                <Sparkles size={18} className="mr-2" />
                                {session ? 'Create New Project' : 'Get Started Free'}
                            </Button>
                        </Link>
                    </div>
                </motion.div>
            </div>
        </section>
    );
}
