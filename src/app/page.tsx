import { Hero } from '@/components/home/Hero';
import { Features } from '@/components/home/Features';
import { HowItWorks } from '@/components/home/HowItWorks';
import { Showcase } from '@/components/home/Showcase';
import { Testimonials } from '@/components/home/Testimonials';
import { CTA } from '@/components/home/CTA';

export default function Home() {
    return (
        <main>
            <Hero />
            <Features />
            <HowItWorks />
            <Showcase />
            <Testimonials />
            <CTA />
        </main>
    );
}
