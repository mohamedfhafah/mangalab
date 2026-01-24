import { Hero } from '@/components/home/Hero';
import { TrustedBy } from '@/components/home/TrustedBy';
import { Features } from '@/components/home/Features';
import { UseCases } from '@/components/home/UseCases';
import { HowItWorks } from '@/components/home/HowItWorks';
import { Showcase } from '@/components/home/Showcase';
import { PricingPreview } from '@/components/home/PricingPreview';
import { Testimonials } from '@/components/home/Testimonials';
import { FAQ } from '@/components/home/FAQ';
import { CTA } from '@/components/home/CTA';

export default function Home() {
    return (
        <div>
            <Hero />
            <TrustedBy />
            <Features />
            <UseCases />
            <HowItWorks />
            <Showcase />
            <PricingPreview />
            <Testimonials />
            <FAQ />
            <CTA />
        </div>
    );
}
