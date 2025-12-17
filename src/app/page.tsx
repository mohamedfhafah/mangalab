import { Hero } from '@/components/home/Hero';
import { Features } from '@/components/home/Features';
import { CTA } from '@/components/home/CTA';
// Note: Header/Footer are likely in layout.tsx, but if not we can add them here or check layout.

export default function Home() {
    return (
        <main>
            <Hero />
            <Features />
            <CTA />
        </main>
    );
}
