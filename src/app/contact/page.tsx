'use client';

import { useState } from 'react';
import { Button, Card } from '@/components/ui';
import { Send, Mail, MessageSquare, User, Sparkles, CheckCircle, AlertCircle } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCsrfToken } from '@/hooks/useCsrfToken';

export default function ContactPage() {
    const t = useTranslations('contact');
    const { token: csrfToken } = useCsrfToken();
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
            if (!csrfToken) {
                setError(t('form.errorGeneric'));
                setIsSubmitting(false);
                return;
            }

            const res = await fetch('/api/contact', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-Token': csrfToken,
                },
                body: JSON.stringify(formData),
            });

            if (!res.ok) {
                const data = await res.json();
                throw new Error(data.error || t('form.errorSend'));
            }

            setSubmitted(true);
            setFormData({ name: '', email: '', subject: '', message: '' });
        } catch (err) {
            setError(err instanceof Error ? err.message : t('form.errorGeneric'));
        } finally {
            setIsSubmitting(false);
        }
    };

    const subjects = [
        { value: '', label: t('subjects.select') },
        { value: 'general', label: t('subjects.general') },
        { value: 'support', label: t('subjects.support') },
        { value: 'billing', label: t('subjects.billing') },
        { value: 'feature', label: t('subjects.feature') },
        { value: 'bug', label: t('subjects.bug') },
        { value: 'partnership', label: t('subjects.partnership') },
        { value: 'other', label: t('subjects.other') },
    ];

    if (submitted) {
        return (
            <div className="min-h-screen pt-24 pb-12 px-4 flex items-center justify-center">
                <Card className="max-w-md w-full p-8 text-center space-y-6 bg-card/80 backdrop-blur-xl border-green-500/20">
                    <div className="w-20 h-20 bg-green-500/20 rounded-full flex items-center justify-center mx-auto">
                        <CheckCircle className="w-10 h-10 text-green-500" />
                    </div>
                    <div>
                        <h2 className="text-2xl font-bold text-foreground mb-2">{t('success.title')}</h2>
                        <p className="text-muted-foreground">
                            {t('success.subtitle')}
                        </p>
                    </div>
                    <Button
                        variant="secondary"
                        onClick={() => setSubmitted(false)}
                        className="mt-4"
                    >
                        {t('success.button')}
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
                    {t('badge')}
                </div>
                <h1 className="text-4xl md:text-5xl font-bold font-display bg-gradient-to-r from-foreground via-foreground to-foreground/60 bg-clip-text text-transparent">
                    {t('title')}
                </h1>
                <p className="text-muted-foreground text-lg max-w-2xl mx-auto">
                    {t('subtitle')}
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
                                <h3 className="font-semibold text-foreground mb-1">{t('info.emailTitle')}</h3>
                                <p className="text-muted-foreground text-sm mb-2">
                                    {t('info.emailDesc')}
                                </p>
                                <a href="mailto:support@mangalab.dev" className="text-primary hover:underline text-sm font-medium">
                                    support@mangalab.dev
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
                                <h3 className="font-semibold text-foreground mb-1">{t('info.featureTitle')}</h3>
                                <p className="text-muted-foreground text-sm">
                                    {t('info.featureDesc')}
                                </p>
                            </div>
                        </div>
                    </Card>

                    <Card className="p-6 bg-gradient-to-br from-primary/5 to-purple-500/5 border-primary/20">
                        <h3 className="font-semibold text-foreground mb-3 flex items-center gap-2">
                            <span className="text-xl">⚡</span> {t('tips.title')}
                        </h3>
                        <ul className="text-sm text-muted-foreground space-y-2">
                            <li className="flex items-start gap-2">
                                <span className="text-primary">•</span>
                                {t('tips.item1')}
                            </li>
                            <li className="flex items-start gap-2">
                                <span className="text-primary">•</span>
                                {t('tips.item2')}
                            </li>
                            <li className="flex items-start gap-2">
                                <span className="text-primary">•</span>
                                {t('tips.item3')}
                            </li>
                        </ul>
                    </Card>
                </div>

                {/* Contact Form */}
                <Card className="lg:col-span-3 p-8 bg-card/80 backdrop-blur-xl border-border">
                    <form method="post" onSubmit={handleSubmit} className="space-y-6">
                        <input type="hidden" name="csrfToken" value={csrfToken ?? ''} />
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
                                    {t('form.name')}
                                </label>
                                <input
                                    type="text"
                                    name="name"
                                    value={formData.name}
                                    onChange={handleChange}
                                    required
                                    placeholder={t('form.placeholderName')}
                                    className="w-full px-4 py-3 bg-background border border-border rounded-xl text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-transparent transition-all"
                                />
                            </div>

                            {/* Email */}
                            <div className="space-y-2">
                                <label className="text-sm font-medium text-foreground flex items-center gap-2">
                                    <Mail size={14} className="text-muted-foreground" />
                                    {t('form.email')}
                                </label>
                                <input
                                    type="email"
                                    name="email"
                                    value={formData.email}
                                    onChange={handleChange}
                                    required
                                    placeholder={t('form.placeholderEmail')}
                                    className="w-full px-4 py-3 bg-background border border-border rounded-xl text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-transparent transition-all"
                                />
                            </div>
                        </div>

                        {/* Subject */}
                        <div className="space-y-2">
                            <label className="text-sm font-medium text-foreground flex items-center gap-2">
                                <MessageSquare size={14} className="text-muted-foreground" />
                                {t('form.subject')}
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
                                {t('form.message')}
                            </label>
                            <textarea
                                name="message"
                                value={formData.message}
                                onChange={handleChange}
                                required
                                rows={6}
                                placeholder={t('form.placeholderMessage')}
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
                            {isSubmitting ? t('form.sending') : t('form.send')}
                        </Button>

                        <p className="text-xs text-muted-foreground text-center">
                            {t('form.privacyNotice')}
                        </p>
                    </form>
                </Card>
            </div>
        </div>
    );
}
