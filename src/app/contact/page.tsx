'use client';

import { useState } from 'react';
import { Button, Card } from '@/components/ui';
import { Send, Mail, MessageSquare, User, Sparkles, CheckCircle, AlertCircle } from 'lucide-react';

export default function ContactPage() {
    const [formData, setFormData] = useState({
        name: '',
        email: '',
        subject: '',
        message: '',
    });
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [submitted, setSubmitted] = useState(false);
    const [error, setError] = useState('');

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
        setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSubmitting(true);
        setError('');

        try {
            const res = await fetch('/api/contact', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(formData),
            });

            if (!res.ok) {
                const data = await res.json();
                throw new Error(data.error || 'Failed to send message');
            }

            setSubmitted(true);
            setFormData({ name: '', email: '', subject: '', message: '' });
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Something went wrong');
        } finally {
            setIsSubmitting(false);
        }
    };

    const subjects = [
        { value: '', label: 'Select a subject' },
        { value: 'general', label: 'General Inquiry' },
        { value: 'support', label: 'Technical Support' },
        { value: 'billing', label: 'Billing Question' },
        { value: 'feature', label: 'Feature Request' },
        { value: 'bug', label: 'Bug Report' },
        { value: 'partnership', label: 'Partnership' },
        { value: 'other', label: 'Other' },
    ];

    if (submitted) {
        return (
            <div className="min-h-screen pt-24 pb-12 px-4 flex items-center justify-center">
                <Card className="max-w-md w-full p-8 text-center space-y-6 bg-card/80 backdrop-blur-xl border-green-500/20">
                    <div className="w-20 h-20 bg-green-500/20 rounded-full flex items-center justify-center mx-auto">
                        <CheckCircle className="w-10 h-10 text-green-500" />
                    </div>
                    <div>
                        <h2 className="text-2xl font-bold text-foreground mb-2">Message Sent!</h2>
                        <p className="text-muted-foreground">
                            Thank you for reaching out. We'll get back to you as soon as possible.
                        </p>
                    </div>
                    <Button
                        variant="secondary"
                        onClick={() => setSubmitted(false)}
                        className="mt-4"
                    >
                        Send Another Message
                    </Button>
                </Card>
            </div>
        );
    }

    return (
        <div className="min-h-screen pt-24 pb-12 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto">
            {/* Header */}
            <div className="text-center mb-12 space-y-4">
                <div className="inline-flex items-center gap-2 px-4 py-2 bg-primary/10 border border-primary/20 rounded-full text-primary text-sm font-medium mb-4">
                    <MessageSquare size={16} />
                    Get in Touch
                </div>
                <h1 className="text-4xl md:text-5xl font-bold font-display bg-gradient-to-r from-foreground via-foreground to-foreground/60 bg-clip-text text-transparent">
                    Contact Us
                </h1>
                <p className="text-muted-foreground text-lg max-w-2xl mx-auto">
                    Have a question, suggestion, or need help? We'd love to hear from you.
                    Fill out the form below and we'll respond as soon as possible.
                </p>
            </div>

            <div className="grid lg:grid-cols-5 gap-8">
                {/* Contact Info Cards */}
                <div className="lg:col-span-2 space-y-6">
                    <Card className="p-6 bg-card/60 backdrop-blur-sm border-border hover:border-primary/30 transition-colors">
                        <div className="flex items-start gap-4">
                            <div className="p-3 bg-primary/10 rounded-xl text-primary">
                                <Mail size={24} />
                            </div>
                            <div>
                                <h3 className="font-semibold text-foreground mb-1">Email Us</h3>
                                <p className="text-muted-foreground text-sm mb-2">
                                    For general inquiries and support
                                </p>
                                <a href="mailto:support@mangalab.ai" className="text-primary hover:underline text-sm font-medium">
                                    support@mangalab.ai
                                </a>
                            </div>
                        </div>
                    </Card>

                    <Card className="p-6 bg-card/60 backdrop-blur-sm border-border hover:border-primary/30 transition-colors">
                        <div className="flex items-start gap-4">
                            <div className="p-3 bg-cyan-500/10 rounded-xl text-cyan-400">
                                <Sparkles size={24} />
                            </div>
                            <div>
                                <h3 className="font-semibold text-foreground mb-1">Feature Requests</h3>
                                <p className="text-muted-foreground text-sm">
                                    Share your ideas for new features and improvements. We're always looking to make MangaLab better!
                                </p>
                            </div>
                        </div>
                    </Card>

                    <Card className="p-6 bg-gradient-to-br from-primary/5 to-purple-500/5 border-primary/20">
                        <h3 className="font-semibold text-foreground mb-3 flex items-center gap-2">
                            <span className="text-xl">⚡</span> Quick Tips
                        </h3>
                        <ul className="text-sm text-muted-foreground space-y-2">
                            <li className="flex items-start gap-2">
                                <span className="text-primary">•</span>
                                Include your account email for faster support
                            </li>
                            <li className="flex items-start gap-2">
                                <span className="text-primary">•</span>
                                For bugs, describe steps to reproduce
                            </li>
                            <li className="flex items-start gap-2">
                                <span className="text-primary">•</span>
                                We typically respond within 24-48 hours
                            </li>
                        </ul>
                    </Card>
                </div>

                {/* Contact Form */}
                <Card className="lg:col-span-3 p-8 bg-card/80 backdrop-blur-xl border-border">
                    <form onSubmit={handleSubmit} className="space-y-6">
                        {error && (
                            <div className="flex items-center gap-3 p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400">
                                <AlertCircle size={20} />
                                <span className="text-sm">{error}</span>
                            </div>
                        )}

                        <div className="grid sm:grid-cols-2 gap-6">
                            {/* Name */}
                            <div className="space-y-2">
                                <label className="text-sm font-medium text-foreground flex items-center gap-2">
                                    <User size={14} className="text-muted-foreground" />
                                    Your Name
                                </label>
                                <input
                                    type="text"
                                    name="name"
                                    value={formData.name}
                                    onChange={handleChange}
                                    required
                                    placeholder="John Doe"
                                    className="w-full px-4 py-3 bg-background border border-border rounded-xl text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-transparent transition-all"
                                />
                            </div>

                            {/* Email */}
                            <div className="space-y-2">
                                <label className="text-sm font-medium text-foreground flex items-center gap-2">
                                    <Mail size={14} className="text-muted-foreground" />
                                    Email Address
                                </label>
                                <input
                                    type="email"
                                    name="email"
                                    value={formData.email}
                                    onChange={handleChange}
                                    required
                                    placeholder="you@example.com"
                                    className="w-full px-4 py-3 bg-background border border-border rounded-xl text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-transparent transition-all"
                                />
                            </div>
                        </div>

                        {/* Subject */}
                        <div className="space-y-2">
                            <label className="text-sm font-medium text-foreground flex items-center gap-2">
                                <MessageSquare size={14} className="text-muted-foreground" />
                                Subject
                            </label>
                            <select
                                name="subject"
                                value={formData.subject}
                                onChange={handleChange}
                                required
                                className="w-full px-4 py-3 bg-background border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-transparent transition-all appearance-none cursor-pointer"
                            >
                                {subjects.map(s => (
                                    <option key={s.value} value={s.value} disabled={!s.value}>
                                        {s.label}
                                    </option>
                                ))}
                            </select>
                        </div>

                        {/* Message */}
                        <div className="space-y-2">
                            <label className="text-sm font-medium text-foreground">
                                Message
                            </label>
                            <textarea
                                name="message"
                                value={formData.message}
                                onChange={handleChange}
                                required
                                rows={6}
                                placeholder="Tell us what's on your mind..."
                                className="w-full px-4 py-3 bg-background border border-border rounded-xl text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-transparent transition-all resize-none"
                            />
                        </div>

                        {/* Submit */}
                        <Button
                            type="submit"
                            variant="cosmic"
                            size="lg"
                            className="w-full"
                            isLoading={isSubmitting}
                            icon={Send}
                        >
                            {isSubmitting ? 'Sending...' : 'Send Message'}
                        </Button>

                        <p className="text-xs text-muted-foreground text-center">
                            By submitting this form, you agree to our privacy policy. We'll never share your information.
                        </p>
                    </form>
                </Card>
            </div>
        </div>
    );
}
