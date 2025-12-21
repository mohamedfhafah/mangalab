import Link from 'next/link';
import { Sparkles, ArrowLeft } from 'lucide-react';

export const metadata = {
    title: 'Terms of Service | MangaLab',
    description: 'Terms of Service for MangaLab manga translation platform',
};

export default function TermsPage() {
    return (
        <div className="min-h-screen pt-24 pb-12 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto">
            <Link href="/" className="inline-flex items-center gap-2 text-primary hover:underline mb-8">
                <ArrowLeft size={16} />
                Back to home
            </Link>

            <div className="flex items-center gap-3 mb-8">
                <div className="flex items-center justify-center w-10 h-10 bg-gradient-to-br from-primary to-secondary rounded-lg text-white">
                    <Sparkles size={20} fill="currentColor" />
                </div>
                <h1 className="text-3xl font-bold">Terms of Service</h1>
            </div>

            <div className="prose prose-invert prose-violet max-w-none space-y-8">
                <p className="text-muted-foreground">
                    Last updated: December 20, 2024
                </p>

                <section>
                    <h2 className="text-xl font-semibold text-white">1. Acceptance of Terms</h2>
                    <p className="text-muted-foreground">
                        By accessing or using MangaLab (&quot;the Service&quot;), you agree to be bound by these Terms of Service. If you do not agree to these terms, please do not use the Service.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold text-white">2. Description of Service</h2>
                    <p className="text-muted-foreground">
                        MangaLab is a platform that uses AI technology to assist with manga translation and text editing. The Service includes:
                    </p>
                    <ul className="list-disc list-inside text-muted-foreground space-y-2">
                        <li>AI-powered text detection and translation</li>
                        <li>Image text removal and replacement</li>
                        <li>Project management for manga pages</li>
                        <li>Credit-based and subscription payment models</li>
                    </ul>
                </section>

                <section>
                    <h2 className="text-xl font-semibold text-white">3. Account Registration</h2>
                    <p className="text-muted-foreground">
                        To use certain features, you must create an account. You agree to:
                    </p>
                    <ul className="list-disc list-inside text-muted-foreground space-y-2">
                        <li>Provide accurate and complete information</li>
                        <li>Maintain the security of your account credentials</li>
                        <li>Notify us immediately of any unauthorized access</li>
                        <li>Be responsible for all activities under your account</li>
                    </ul>
                </section>

                <section>
                    <h2 className="text-xl font-semibold text-white">4. Payments and Subscriptions</h2>
                    <h3 className="text-lg font-medium text-white mt-4">Credits</h3>
                    <p className="text-muted-foreground">
                        Credits are used to process manga pages. Credits are non-refundable once used. Unused credits do not expire.
                    </p>

                    <h3 className="text-lg font-medium text-white mt-4">Subscriptions</h3>
                    <p className="text-muted-foreground">
                        Subscriptions renew automatically unless canceled. You can cancel anytime from your billing settings. Refunds are handled on a case-by-case basis.
                    </p>

                    <h3 className="text-lg font-medium text-white mt-4">Payment Processing</h3>
                    <p className="text-muted-foreground">
                        All payments are processed securely by Stripe. By making a purchase, you agree to Stripe&apos;s terms of service.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold text-white">5. Acceptable Use</h2>
                    <p className="text-muted-foreground">You agree NOT to:</p>
                    <ul className="list-disc list-inside text-muted-foreground space-y-2">
                        <li>Upload content you do not have rights to use</li>
                        <li>Use the Service for illegal purposes</li>
                        <li>Attempt to circumvent security measures</li>
                        <li>Share account credentials with others</li>
                        <li>Use automated tools to abuse the Service</li>
                        <li>Upload malicious files or content</li>
                    </ul>
                </section>

                <section>
                    <h2 className="text-xl font-semibold text-white">6. Intellectual Property</h2>
                    <p className="text-muted-foreground">
                        You retain ownership of content you upload. By using the Service, you grant us a limited license to process your content for the purpose of providing the Service. We do not claim ownership of your translated manga.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold text-white">7. AI-Generated Content</h2>
                    <p className="text-muted-foreground">
                        Translations and text processing are performed by AI. While we strive for accuracy, we do not guarantee the quality or correctness of AI-generated content. You are responsible for reviewing and editing translations.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold text-white">8. Limitation of Liability</h2>
                    <p className="text-muted-foreground">
                        The Service is provided &quot;as is&quot; without warranties. We are not liable for:
                    </p>
                    <ul className="list-disc list-inside text-muted-foreground space-y-2">
                        <li>Errors or inaccuracies in translations</li>
                        <li>Service interruptions or downtime</li>
                        <li>Loss of data or content</li>
                        <li>Indirect or consequential damages</li>
                    </ul>
                </section>

                <section>
                    <h2 className="text-xl font-semibold text-white">9. Account Termination</h2>
                    <p className="text-muted-foreground">
                        We reserve the right to suspend or terminate accounts that violate these terms. You may delete your account at any time from your profile settings.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold text-white">10. Changes to Terms</h2>
                    <p className="text-muted-foreground">
                        We may modify these terms at any time. Continued use of the Service after changes constitutes acceptance of the new terms.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold text-white">11. Governing Law</h2>
                    <p className="text-muted-foreground">
                        These terms are governed by applicable laws. Any disputes shall be resolved through appropriate legal channels.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold text-white">12. Contact</h2>
                    <p className="text-muted-foreground">
                        For questions about these Terms, contact us at:
                    </p>
                    <p className="text-primary">support@mangalab.dev</p>
                </section>
            </div>
        </div>
    );
}
