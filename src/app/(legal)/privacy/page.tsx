import Link from 'next/link';
import { Sparkles, ArrowLeft } from 'lucide-react';

export const metadata = {
    title: 'Privacy Policy | MangaLab',
    description: 'Privacy Policy for MangaLab manga translation platform',
};

export default function PrivacyPage() {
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
                <h1 className="text-3xl font-bold">Privacy Policy</h1>
            </div>

            <div className="prose prose-invert prose-violet max-w-none space-y-8">
                <p className="text-muted-foreground">
                    Last updated: December 20, 2024
                </p>

                <section>
                    <h2 className="text-xl font-semibold text-white">1. Introduction</h2>
                    <p className="text-muted-foreground">
                        MangaLab (&quot;we&quot;, &quot;our&quot;, or &quot;us&quot;) is committed to protecting your privacy. This Privacy Policy explains how we collect, use, disclose, and safeguard your information when you use our manga translation platform.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold text-white">2. Information We Collect</h2>
                    <h3 className="text-lg font-medium text-white mt-4">Account Information</h3>
                    <ul className="list-disc list-inside text-muted-foreground space-y-2">
                        <li>Name and email address</li>
                        <li>Profile picture (if using social login)</li>
                        <li>Password (encrypted)</li>
                    </ul>

                    <h3 className="text-lg font-medium text-white mt-4">Usage Information</h3>
                    <ul className="list-disc list-inside text-muted-foreground space-y-2">
                        <li>Projects and pages you create</li>
                        <li>Credit usage and transaction history</li>
                        <li>IP address and browser information for security</li>
                    </ul>

                    <h3 className="text-lg font-medium text-white mt-4">Payment Information</h3>
                    <p className="text-muted-foreground">
                        Payment processing is handled by Stripe. We do not store your credit card details. Stripe&apos;s privacy policy applies to payment data.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold text-white">3. How We Use Your Information</h2>
                    <ul className="list-disc list-inside text-muted-foreground space-y-2">
                        <li>To provide and maintain our service</li>
                        <li>To process payments and manage subscriptions</li>
                        <li>To send service-related notifications</li>
                        <li>To detect and prevent fraud or abuse</li>
                        <li>To improve our platform and user experience</li>
                    </ul>
                </section>

                <section>
                    <h2 className="text-xl font-semibold text-white">4. Data Storage and Security</h2>
                    <p className="text-muted-foreground">
                        Your data is stored securely using industry-standard encryption. We use secure HTTPS connections, encrypted passwords (bcrypt), and implement rate limiting to protect against attacks.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold text-white">5. Third-Party Services</h2>
                    <p className="text-muted-foreground">We use the following third-party services:</p>
                    <ul className="list-disc list-inside text-muted-foreground space-y-2">
                        <li><strong>Stripe</strong> - Payment processing</li>
                        <li><strong>Google Cloud / Gemini AI</strong> - Image processing and translation</li>
                        <li><strong>Google OAuth</strong> - Social login (optional)</li>
                        <li><strong>GitHub OAuth</strong> - Social login (optional)</li>
                        <li><strong>Resend</strong> - Email delivery</li>
                    </ul>
                </section>

                <section>
                    <h2 className="text-xl font-semibold text-white">6. Your Rights</h2>
                    <p className="text-muted-foreground">You have the right to:</p>
                    <ul className="list-disc list-inside text-muted-foreground space-y-2">
                        <li>Access your personal data</li>
                        <li>Correct inaccurate data</li>
                        <li>Delete your account and associated data</li>
                        <li>Export your data</li>
                        <li>Opt out of marketing communications</li>
                    </ul>
                </section>

                <section>
                    <h2 className="text-xl font-semibold text-white">7. Cookies</h2>
                    <p className="text-muted-foreground">
                        We use essential cookies for authentication and session management. No tracking cookies are used without your consent.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold text-white">8. Children&apos;s Privacy</h2>
                    <p className="text-muted-foreground">
                        Our service is not intended for users under 13 years of age. We do not knowingly collect personal information from children.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold text-white">9. Changes to This Policy</h2>
                    <p className="text-muted-foreground">
                        We may update this Privacy Policy from time to time. We will notify you of any changes by posting the new policy on this page and updating the &quot;Last updated&quot; date.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold text-white">10. Contact Us</h2>
                    <p className="text-muted-foreground">
                        If you have questions about this Privacy Policy, please contact us at:
                    </p>
                    <p className="text-primary">support@mangalab.dev</p>
                </section>
            </div>
        </div>
    );
}
