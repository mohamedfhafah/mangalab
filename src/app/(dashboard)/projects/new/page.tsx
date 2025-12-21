'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { Button, Input, Card, MangaBackground } from '@/components/ui';
import FileUpload, { UploadedFile } from '@/components/FileUpload';
import { SUPPORTED_LANGUAGES, COLOR_STYLES, RESOLUTIONS } from '@/types';
import { extractPagesFromPDF } from '@/lib/pdf';
import { cn } from '@/lib/utils';
import { Crown, Sparkles, Wand2, Palette, Globe, Zap, Upload, AlertCircle, ArrowRight, ArrowLeft, Check, Maximize2 } from 'lucide-react';

interface ExtractedPage {
    id: string;
    pageNumber: number;
    blob: Blob;
    preview: string;
    isBlank?: boolean;
    isManga?: boolean;
    isSelected: boolean;
}

export default function NewProjectPage() {
    const { data: session, status } = useSession();
    const router = useRouter();
    const [step, setStep] = useState(1);
    const [isLoading, setIsLoading] = useState(false);
    const [isProcessing, setIsProcessing] = useState(false);
    const [error, setError] = useState('');

    const [_uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);
    const [extractedPages, setExtractedPages] = useState<ExtractedPage[]>([]);
    const [projectName, setProjectName] = useState('');

    const [settings, setSettings] = useState({
        colorize: true,
        translate: false,
        colorStyle: 'ANIME',
        customStylePrompt: '',
        targetLang: 'en',
        customLang: '',
        useCustomLang: false,
        resolution: 'HD',
        aiModel: 'FLASH' as 'FLASH' | 'PRO',
    });

    const userPlan = session?.user?.plan || 'FREE';
    const isProPlus = userPlan === 'PRO_PLUS';

    // Debugging Session & Credit Logic
    const estimatedCost = extractedPages.filter(p => p.isSelected).length *
        (RESOLUTIONS.find(r => `${r.value}_${r.model.toUpperCase()}` === `${settings.resolution}_${settings.aiModel}`)?.credits || 1);

    console.log('[Wizard Debug]', {
        status,
        hasUser: !!session?.user,
        credits: session?.user?.credits,
        isUnlimited: session?.user?.isUnlimited,
        estimatedCost,
        canAfford: session?.user ? (session.user.isUnlimited || (session.user.credits || 0) >= estimatedCost) : 'unknown'
    });

    const handleFilesChange = async (files: UploadedFile[]) => {
        setUploadedFiles(files);
        setError('');

        const validFiles = files.filter(f => f.status !== 'error');

        if (validFiles.length > 0) {
            setIsProcessing(true);
            const allPages: ExtractedPage[] = [];
            let pageCounter = 0;

            for (const file of validFiles) {
                try {
                    if (file.file.type === 'application/pdf') {
                        const result = await extractPagesFromPDF(file.file, { scale: 1.5, maxPages: 50 });

                        for (const page of result.pages) {
                            const preview = URL.createObjectURL(page.imageBlob);
                            allPages.push({
                                id: `${file.id}-${page.pageNumber}`,
                                pageNumber: ++pageCounter,
                                blob: page.imageBlob,
                                preview,
                                isSelected: true,
                            });
                        }
                    } else {
                        const preview = URL.createObjectURL(file.file);
                        allPages.push({
                            id: file.id,
                            pageNumber: ++pageCounter,
                            blob: file.file,
                            preview,
                            isSelected: true,
                        });
                    }
                } catch (err) {
                    console.error('Error processing file:', err);
                }
            }

            setExtractedPages(allPages);
            setIsProcessing(false);

            if (!projectName && validFiles[0]) {
                const name = validFiles[0].file.name.replace(/\.[^/.]+$/, '');
                setProjectName(name);
            }
        }
    };

    const togglePageSelection = (pageId: string) => {
        setExtractedPages(pages =>
            pages.map(p =>
                p.id === pageId ? { ...p, isSelected: !p.isSelected } : p
            )
        );
    };

    const selectAllPages = () => {
        setExtractedPages(pages => pages.map(p => ({ ...p, isSelected: true })));
    };

    const deselectAllPages = () => {
        setExtractedPages(pages => pages.map(p => ({ ...p, isSelected: false })));
    };

    const selectedPages = extractedPages.filter(p => p.isSelected);

    // Calculate estimated cost
    const getEstimatedCost = () => {
        const resolution = RESOLUTIONS.find(r => `${r.value}_${r.model.toUpperCase()}` === `${settings.resolution}_${settings.aiModel}`);
        const creditsPerPage = resolution?.credits || 1;
        return selectedPages.length * creditsPerPage;
    };

    const handleSubmit = async () => {
        if (selectedPages.length === 0) {
            setError('Please select at least one page');
            return;
        }

        // Credit Check
        if (session?.user) {
            const cost = getEstimatedCost();
            const { credits, isUnlimited } = session.user;

            if (!isUnlimited && credits < cost) {
                setError(`Insufficient credits. You need ${cost} but have ${credits}.`);
                // Use a toast or just set error
                return;
            }
        }

        setIsLoading(true);
        setError('');

        try {
            const projectRes = await fetch('/api/projects', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name: projectName,
                    colorize: settings.colorize,
                    translate: settings.translate,
                    colorStyle: settings.colorStyle,
                    customStylePrompt: settings.colorStyle === 'CUSTOM' ? settings.customStylePrompt : undefined,
                    targetLang: settings.useCustomLang ? settings.customLang : settings.targetLang,
                    resolution: settings.resolution,
                    aiModel: settings.aiModel,
                }),
            });

            if (!projectRes.ok) {
                const data = await projectRes.json();
                throw new Error(data.error || 'Failed to create project');
            }

            const { project } = await projectRes.json();

            const formData = new FormData();
            for (const page of selectedPages) {
                formData.append('files', page.blob, `page-${page.pageNumber}.png`);
            }

            const uploadRes = await fetch(`/api/projects/${project.id}`, {
                method: 'POST',
                body: formData,
            });

            if (!uploadRes.ok) {
                throw new Error('Failed to upload pages');
            }

            router.push(`/projects/${project.id}`);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Something went wrong');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="min-h-screen pt-24 pb-12 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto space-y-8 relative">
            <MangaBackground />

            <div className="relative z-10 w-full max-w-4xl mx-auto">
                {/* Progress Steps */}
                <div className="flex items-center justify-between mb-12 max-w-2xl mx-auto relative">
                    {/* Step 1 */}
                    <div className={cn("flex flex-col items-center gap-2 z-10", step >= 1 ? "text-primary" : "text-zinc-500")}>
                        <div className={cn(
                            "w-10 h-10 rounded-full flex items-center justify-center border-2 bg-background transition-colors duration-300",
                            step >= 1 ? "border-primary text-primary shadow-[0_0_15px_rgba(124,58,237,0.4)]" : "border-border bg-muted"
                        )}>
                            {step > 1 ? <Check size={20} /> : <span className="font-bold">1</span>}
                        </div>
                        <span className="text-xs font-bold tracking-wider uppercase">Upload</span>
                    </div>

                    {/* Bridge 1-2 */}
                    <div className={cn("absolute top-5 left-10 right-1/2 h-0.5 -mt-px w-[calc(50%-2.5rem)]", step > 1 ? "bg-primary" : "bg-border")} />

                    {/* Step 2 */}
                    <div className={cn("flex flex-col items-center gap-2 z-10", step >= 2 ? "text-primary" : "text-muted-foreground")}>
                        <div className={cn(
                            "w-10 h-10 rounded-full flex items-center justify-center border-2 bg-background transition-colors duration-300",
                            step >= 2 ? "border-primary text-primary shadow-[0_0_15px_rgba(124,58,237,0.4)]" : "border-border bg-muted"
                        )}>
                            {step > 2 ? <Check size={20} /> : <span className="font-bold">2</span>}
                        </div>
                        <span className="text-xs font-bold tracking-wider uppercase">Settings</span>
                    </div>

                    {/* Bridge 2-3 */}
                    <div className={cn("absolute top-5 left-1/2 right-10 h-0.5 -mt-px w-[calc(50%-4rem)] translate-x-8", step > 2 ? "bg-primary" : "bg-border")} />

                    {/* Step 3 */}
                    <div className={cn("flex flex-col items-center gap-2 z-10", step >= 3 ? "text-primary" : "text-muted-foreground")}>
                        <div className={cn(
                            "w-10 h-10 rounded-full flex items-center justify-center border-2 bg-background transition-colors duration-300",
                            step >= 3 ? "border-primary text-primary shadow-[0_0_15px_rgba(124,58,237,0.4)]" : "border-border bg-muted"
                        )}>
                            <span className="font-bold">3</span>
                        </div>
                        <span className="text-xs font-bold tracking-wider uppercase">Review</span>
                    </div>
                </div>

                {/* Error Display */}
                {error && (
                    <div className="mb-6 p-4 bg-red-500/10 border border-red-500/20 rounded-xl flex items-center text-red-400 gap-3 animate-pulse">
                        <AlertCircle size={20} />
                        <span className="font-medium">{error}</span>
                    </div>
                )}

                {/* Step 1: Upload */}
                {step === 1 && (
                    <Card variant="glass" className="p-8 space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500 bg-card/60 border-border">
                        <div className="text-center space-y-2">
                            <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4 border border-primary/20">
                                <Upload size={32} className="text-primary" />
                            </div>
                            <h1 className="text-3xl font-display font-bold text-foreground">Upload Your Manga</h1>
                            <p className="text-muted-foreground">Upload a PDF chapter or individual images to get started</p>
                        </div>

                        <FileUpload
                            onFilesChange={handleFilesChange}
                            maxFiles={50}
                            maxSize={50 * 1024 * 1024}
                        />

                        {isProcessing && (
                            <div className="flex flex-col items-center justify-center py-8 gap-4">
                                <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
                                <span className="text-sm font-medium text-primary animate-pulse">Running smart extraction...</span>
                            </div>
                        )}

                        {extractedPages.length > 0 && !isProcessing && (
                            <div className="space-y-4">
                                <div className="flex items-center justify-between">
                                    <div className="text-sm font-medium text-muted-foreground">
                                        <span className="text-foreground">{selectedPages.length}</span> pages selected
                                    </div>
                                    <div className="flex gap-2">
                                        <button onClick={selectAllPages} className="text-xs font-medium text-primary hover:text-primary/80 transition-colors">Select All</button>
                                        <span className="text-muted-foreground">|</span>
                                        <button onClick={deselectAllPages} className="text-xs font-medium text-muted-foreground hover:text-foreground transition-colors">Deselect All</button>
                                    </div>
                                </div>

                                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3 max-h-[400px] overflow-y-auto p-2 bg-muted/30 rounded-xl border border-border/50">
                                    {extractedPages.map((page) => (
                                        <div
                                            key={page.id}
                                            className={cn(
                                                "group relative aspect-[2/3] rounded-lg overflow-hidden cursor-pointer transition-all duration-200 border-2",
                                                page.isSelected
                                                    ? "border-primary ring-2 ring-primary/20"
                                                    : "border-transparent opacity-60 hover:opacity-100"
                                            )}
                                            onClick={() => togglePageSelection(page.id)}
                                        >
                                            <img src={page.preview} alt={`Page ${page.pageNumber}`} className="w-full h-full object-cover" />
                                            {page.isSelected && (
                                                <div className="absolute inset-0 bg-primary/20 flex items-center justify-center backdrop-blur-[1px]">
                                                    <div className="bg-primary text-white rounded-full p-1 shadow-lg">
                                                        <Check size={14} strokeWidth={3} />
                                                    </div>
                                                </div>
                                            )}
                                            <div className="absolute bottom-1 right-1 bg-black/60 text-white text-[10px] px-1.5 py-0.5 rounded font-mono">
                                                {page.pageNumber}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        <div className="flex justify-end gap-3 pt-4 border-t border-border/50">
                            <Button variant="ghost" onClick={() => router.back()}>Cancel</Button>
                            <Button
                                variant="cosmic"
                                onClick={() => setStep(2)}
                                disabled={selectedPages.length === 0}
                                icon={ArrowRight}
                            >
                                Continue
                            </Button>
                        </div>
                    </Card>
                )}

                {/* Step 2: Settings */}
                {step === 2 && (
                    <Card variant="glass" className="p-8 space-y-8 animate-in fade-in slide-in-from-right-8 duration-500 bg-card/60 border-border">
                        <div className="text-center space-y-2">
                            <div className="w-16 h-16 bg-secondary/10 rounded-full flex items-center justify-center mx-auto mb-4 border border-secondary/20">
                                <Wand2 size={32} className="text-secondary" />
                            </div>
                            <h1 className="text-3xl font-display font-bold text-foreground">Configure Project</h1>
                            <p className="text-muted-foreground">Select AI operations and styles</p>
                        </div>

                        <div className="space-y-8">
                            <div className="space-y-4">
                                <Input
                                    label="Project Name"
                                    placeholder="e.g. One Piece Chapter 1090"
                                    value={projectName}
                                    onChange={(e) => setProjectName(e.target.value)}
                                    className="text-lg bg-input border-border text-foreground"
                                />
                            </div>

                            {/* Operations */}
                            <div className="space-y-4">
                                <label className="text-sm font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                                    <Zap size={14} /> Operations
                                </label>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <button
                                        className={cn(
                                            "flex items-start gap-4 p-4 rounded-xl border transition-all text-left",
                                            settings.colorize
                                                ? "bg-primary/10 border-primary shadow-[0_0_10px_rgba(124,58,237,0.2)]"
                                                : "bg-muted/50 border-border hover:border-border/80"
                                        )}
                                        onClick={() => setSettings({ ...settings, colorize: !settings.colorize })}
                                    >
                                        <div className={cn("p-2 rounded-lg", settings.colorize ? "bg-primary text-white" : "bg-muted text-muted-foreground")}>
                                            <Palette size={20} />
                                        </div>
                                        <div>
                                            <h3 className={cn("font-bold", settings.colorize ? "text-primary" : "text-foreground")}>Colorize</h3>
                                            <p className="text-xs text-muted-foreground mt-1">Convert B&W manga to full color using AI analysis.</p>
                                        </div>
                                    </button>

                                    <button
                                        className={cn(
                                            "flex items-start gap-4 p-4 rounded-xl border transition-all text-left",
                                            settings.translate
                                                ? "bg-secondary/10 border-secondary shadow-[0_0_10px_rgba(34,211,238,0.2)]"
                                                : "bg-muted/50 border-border hover:border-border/80"
                                        )}
                                        onClick={() => setSettings({ ...settings, translate: !settings.translate })}
                                    >
                                        <div className={cn("p-2 rounded-lg", settings.translate ? "bg-secondary text-black" : "bg-muted text-muted-foreground")}>
                                            <Globe size={20} />
                                        </div>
                                        <div>
                                            <h3 className={cn("font-bold", settings.translate ? "text-secondary" : "text-foreground")}>Translate</h3>
                                            <p className="text-xs text-muted-foreground mt-1">Detect text and translate to your target language.</p>
                                        </div>
                                    </button>
                                </div>
                            </div>

                            {/* Color Styles */}
                            {settings.colorize && (
                                <div className="space-y-4 animate-in fade-in slide-in-from-top-2">
                                    <label className="text-sm font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                                        <Sparkles size={14} /> Color Style
                                    </label>
                                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                                        {COLOR_STYLES.map((style) => {
                                            const isSelected = settings.colorStyle === style.value;
                                            const isCustom = style.value === 'CUSTOM';
                                            const isLocked = isCustom && !isProPlus;

                                            return (
                                                <button
                                                    key={style.value}
                                                    className={cn(
                                                        "relative flex flex-col items-center justify-center p-3 rounded-xl border transition-all gap-2 h-28 group",
                                                        isSelected
                                                            ? "bg-gradient-to-br from-primary/20 to-purple-900/40 border-primary ring-2 ring-primary/20"
                                                            : "bg-muted/50 border-border hover:border-border/80",
                                                        isLocked && "opacity-50 cursor-not-allowed grayscale"
                                                    )}
                                                    onClick={() => !isLocked && setSettings({ ...settings, colorStyle: style.value })}
                                                    disabled={isLocked}
                                                >
                                                    <span className="text-2xl group-hover:scale-110 transition-transform duration-300">{style.icon}</span>
                                                    <span className={cn("text-xs font-medium text-center", isSelected ? "text-primary" : "text-muted-foreground")}>
                                                        {style.label}
                                                    </span>
                                                    {isLocked && (
                                                        <div className="absolute top-2 right-2 text-yellow-500">🔒</div>
                                                    )}
                                                </button>
                                            );
                                        })}
                                    </div>

                                    {settings.colorStyle === 'CUSTOM' && isProPlus && (
                                        <div className="space-y-2">
                                            <label className="text-xs font-medium text-yellow-500 flex items-center gap-1">
                                                <Crown size={12} /> Pro Custom Prompt
                                            </label>
                                            <textarea
                                                className="w-full bg-input border border-yellow-500/30 rounded-lg p-3 text-sm focus:outline-none focus:border-yellow-500/50 placeholder:text-muted-foreground resize-none h-24 text-foreground"
                                                placeholder="Describe your style... e.g. 'Cyberpunk neon colors with high contrast and glowing effects'"
                                                value={settings.customStylePrompt}
                                                onChange={(e) => setSettings({ ...settings, customStylePrompt: e.target.value })}
                                            />
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Languages */}
                            {settings.translate && (
                                <div className="space-y-4 animate-in fade-in slide-in-from-top-2">
                                    <label className="text-sm font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                                        <Globe size={14} /> Target Language
                                    </label>
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                        {SUPPORTED_LANGUAGES.map((lang) => (
                                            <button
                                                key={lang.code}
                                                className={cn(
                                                    "flex items-center gap-3 p-3 rounded-lg border text-left transition-all",
                                                    !settings.useCustomLang && settings.targetLang === lang.code
                                                        ? "bg-secondary/10 border-secondary ring-1 ring-secondary/20"
                                                        : "bg-muted/50 border-border hover:bg-muted"
                                                )}
                                                onClick={() => setSettings({ ...settings, targetLang: lang.code, useCustomLang: false })}
                                            >
                                                <span className="text-xl">{lang.flag}</span>
                                                <span className={cn("text-sm font-medium", !settings.useCustomLang && settings.targetLang === lang.code ? "text-secondary" : "text-foreground")}>
                                                    {lang.name}
                                                </span>
                                            </button>
                                        ))}
                                    </div>

                                    {/* Custom Language for Pro+ */}
                                    {isProPlus && (
                                        <div className="mt-4 p-4 rounded-xl bg-yellow-500/5 border border-yellow-500/20">
                                            <label className="text-xs font-medium text-yellow-500 flex items-center gap-1 mb-2">
                                                <Crown size={12} /> Pro+ Custom Language
                                            </label>
                                            <div className="flex gap-3">
                                                <button
                                                    className={cn(
                                                        "px-4 py-2 rounded-lg border text-sm font-medium transition-all",
                                                        settings.useCustomLang
                                                            ? "bg-yellow-500/20 border-yellow-500 text-yellow-400"
                                                            : "bg-muted/50 border-border text-muted-foreground hover:bg-muted"
                                                    )}
                                                    onClick={() => setSettings({ ...settings, useCustomLang: !settings.useCustomLang })}
                                                >
                                                    {settings.useCustomLang ? '✓ Using Custom' : 'Use Custom Language'}
                                                </button>
                                                {settings.useCustomLang && (
                                                    <Input
                                                        placeholder="e.g. Vietnamese, Thai, Korean..."
                                                        value={settings.customLang}
                                                        onChange={(e) => setSettings({ ...settings, customLang: e.target.value })}
                                                        className="flex-1 bg-input border-yellow-500/30 text-foreground"
                                                    />
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Resolution Selection */}
                            <div className="space-y-4 animate-in fade-in slide-in-from-top-2">
                                <label className="text-sm font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                                    <Maximize2 size={14} /> Output Resolution
                                </label>
                                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                                    {RESOLUTIONS.map((res, _index) => {
                                        const isAvailable = res.available.includes(userPlan);
                                        // Create unique key combining resolution and model
                                        const resKey = `${res.value}_${res.model.toUpperCase()}`;
                                        const currentKey = `${settings.resolution}_${settings.aiModel}`;
                                        const isSelected = resKey === currentKey;

                                        return (
                                            <button
                                                key={resKey}
                                                className={cn(
                                                    "relative flex flex-col items-center justify-center p-4 rounded-xl border transition-all gap-1",
                                                    isSelected
                                                        ? "bg-gradient-to-br from-primary/20 to-purple-900/40 border-primary ring-2 ring-primary/20"
                                                        : "bg-muted/50 border-border hover:border-border/80",
                                                    !isAvailable && "opacity-50 cursor-not-allowed grayscale"
                                                )}
                                                onClick={() => isAvailable && setSettings({
                                                    ...settings,
                                                    resolution: res.value,
                                                    aiModel: res.model.toUpperCase() as 'FLASH' | 'PRO'
                                                })}
                                                disabled={!isAvailable}
                                            >
                                                {/* Premium Badge */}
                                                {res.premium && (
                                                    <div className="absolute top-2 right-2 flex items-center gap-1 text-amber-500">
                                                        <Crown size={12} />
                                                        <span className="text-[10px] font-bold">PRO</span>
                                                    </div>
                                                )}

                                                <span className={cn(
                                                    "text-base font-bold",
                                                    isSelected ? "text-primary" : "text-foreground"
                                                )}>
                                                    {res.label}
                                                </span>

                                                {/* Credit Cost */}
                                                <span className={cn(
                                                    "text-xs font-semibold px-2 py-0.5 rounded-full mt-1",
                                                    res.premium
                                                        ? "bg-amber-500/20 text-amber-400"
                                                        : "bg-green-500/20 text-green-400"
                                                )}>
                                                    {res.credits} credit{res.credits > 1 ? 's' : ''}/page
                                                </span>

                                                {/* Description */}
                                                <span className="text-[10px] text-muted-foreground mt-1">
                                                    {res.description}
                                                </span>

                                                {!isAvailable && (
                                                    <div className="absolute inset-0 flex items-center justify-center bg-background/80 rounded-xl">
                                                        <span className="text-xs text-muted-foreground flex items-center gap-1">
                                                            <Crown size={12} className="text-amber-500" />
                                                            Upgrade Required
                                                        </span>
                                                    </div>
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>

                                {/* Warning for premium resolutions */}
                                {settings.aiModel === 'PRO' && (
                                    <div className="flex items-start gap-3 p-3 rounded-lg bg-amber-500/10 border border-amber-500/20">
                                        <AlertCircle size={18} className="text-amber-500 flex-shrink-0 mt-0.5" />
                                        <div className="text-sm">
                                            <p className="font-medium text-amber-400">Pro Model Selected</p>
                                            <p className="text-muted-foreground text-xs mt-1">
                                                Pro model uses more credits and takes longer to process, but provides superior quality results.
                                            </p>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="flex justify-between pt-6 border-t border-border/50">
                            <Button variant="ghost" onClick={() => setStep(1)} icon={ArrowLeft}>Back</Button>
                            <Button
                                variant="cosmic"
                                onClick={() => setStep(3)}
                                icon={ArrowRight}
                                disabled={!projectName || (!settings.colorize && !settings.translate)}
                            >
                                Review
                            </Button>
                        </div>
                    </Card>
                )}

                {/* Step 3: Review */}
                {step === 3 && (
                    <Card variant="glass" className="p-8 space-y-8 animate-in fade-in slide-in-from-right-8 duration-500 bg-card/60 border-border">
                        <div className="text-center space-y-2">
                            <div className="w-16 h-16 bg-green-500/10 rounded-full flex items-center justify-center mx-auto mb-4 border border-green-500/20">
                                <Check size={32} className="text-green-500" />
                            </div>
                            <h1 className="text-3xl font-display font-bold text-foreground">Ready to Launch?</h1>
                            <p className="text-muted-foreground">Review your settings before processing</p>
                        </div>

                        {/* Credit Warning Banner */}
                        {session?.user && !session.user.isUnlimited && session.user.credits < getEstimatedCost() && (
                            <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4 flex items-start gap-3 animate-in fade-in slide-in-from-top-2">
                                <AlertCircle className="text-red-500 mt-0.5 flex-shrink-0" size={20} />
                                <div className="space-y-1">
                                    <h3 className="font-bold text-red-400">Insufficient Credits</h3>
                                    <p className="text-sm text-red-300/80">
                                        This project requires <span className="font-bold text-white">{getEstimatedCost()} credits</span>,
                                        but you only have <span className="font-bold text-white">{session.user.credits}</span>.
                                    </p>
                                    <div className="pt-2 flex gap-3">
                                        <Button size="sm" variant="outline" className="h-8 border-red-500/30 text-red-400 hover:bg-red-500/10" onClick={() => router.push('/pricing')}>
                                            Get More Credits
                                        </Button>
                                        <Button size="sm" variant="ghost" className="h-8 text-red-300 hover:text-white" onClick={() => setStep(1)}>
                                            Select Fewer Pages
                                        </Button>
                                    </div>
                                </div>
                            </div>
                        )}

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-6 bg-muted/30 rounded-2xl border border-border/50">
                            {/* Left Column - Basic Info */}
                            <div className="space-y-4">
                                <div>
                                    <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Project Name</h3>
                                    <p className="text-lg font-medium text-foreground">{projectName}</p>
                                </div>
                                <div>
                                    <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Operations</h3>
                                    <div className="flex gap-2">
                                        {settings.colorize && <span className="text-xs bg-primary/20 text-primary px-2 py-1 rounded border border-primary/20">Colorize</span>}
                                        {settings.translate && <span className="text-xs bg-secondary/20 text-secondary px-2 py-1 rounded border border-secondary/20">Translate</span>}
                                    </div>
                                </div>
                                <div>
                                    <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Pages Selected</h3>
                                    <p className="text-sm font-medium text-foreground">{selectedPages.length} pages</p>
                                </div>
                            </div>

                            {/* Right Column - Settings & Cost */}
                            <div className="space-y-4">
                                {settings.colorize && (
                                    <div>
                                        <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Color Style</h3>
                                        <p className="text-sm font-medium flex items-center gap-2 text-foreground">
                                            {COLOR_STYLES.find(s => s.value === settings.colorStyle)?.icon}
                                            {COLOR_STYLES.find(s => s.value === settings.colorStyle)?.label}
                                        </p>
                                    </div>
                                )}
                                {settings.translate && (
                                    <div>
                                        <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Target Language</h3>
                                        <p className="text-sm font-medium text-foreground">
                                            {settings.useCustomLang
                                                ? settings.customLang
                                                : SUPPORTED_LANGUAGES.find(l => l.code === settings.targetLang)?.name || settings.targetLang}
                                        </p>
                                    </div>
                                )}
                                <div>
                                    <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Resolution</h3>
                                    <p className="text-sm font-medium text-foreground flex items-center gap-2">
                                        {RESOLUTIONS.find(r => `${r.value}_${r.model.toUpperCase()}` === `${settings.resolution}_${settings.aiModel}`)?.label || `${settings.resolution} (${settings.aiModel})`}
                                        {settings.aiModel === 'PRO' && (
                                            <span className="text-[10px] bg-amber-500/20 text-amber-400 px-1.5 py-0.5 rounded font-bold">PRO</span>
                                        )}
                                    </p>
                                </div>

                                {/* Cost Breakdown */}
                                <div className="pt-3 border-t border-border/50">
                                    <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Cost Breakdown</h3>
                                    <div className="space-y-1.5">
                                        <div className="flex justify-between text-sm">
                                            <span className="text-muted-foreground">Credits per page:</span>
                                            <span className="text-foreground font-medium">
                                                {RESOLUTIONS.find(r => `${r.value}_${r.model.toUpperCase()}` === `${settings.resolution}_${settings.aiModel}`)?.credits || 1}
                                            </span>
                                        </div>
                                        <div className="flex justify-between text-sm">
                                            <span className="text-muted-foreground">Pages selected:</span>
                                            <span className="text-foreground font-medium">{selectedPages.length}</span>
                                        </div>
                                        <div className="flex justify-between text-base font-bold pt-2 border-t border-border/30">
                                            <span className="text-foreground flex items-center gap-1.5">
                                                <Zap size={14} className="text-yellow-400" />
                                                Total Cost:
                                            </span>
                                            <span className="text-primary">
                                                {selectedPages.length * (RESOLUTIONS.find(r => `${r.value}_${r.model.toUpperCase()}` === `${settings.resolution}_${settings.aiModel}`)?.credits || 1)} credits
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="flex justify-between pt-6 border-t border-border/50">
                            <Button variant="ghost" onClick={() => setStep(2)} icon={ArrowLeft}>Back</Button>
                            <Button
                                variant="cosmic"
                                onClick={handleSubmit}
                                isLoading={isLoading}
                                icon={Sparkles}
                                className={cn(
                                    "px-8 shadow-[0_0_30px_rgba(124,58,237,0.4)] hover:shadow-[0_0_50px_rgba(124,58,237,0.6)]",
                                    session?.user && !session?.user.isUnlimited && session.user.credits < getEstimatedCost() && "opacity-50 cursor-not-allowed grayscale"
                                )}
                                disabled={!projectName || (!settings.colorize && !settings.translate) || (session?.user && !session?.user.isUnlimited && session.user.credits < getEstimatedCost()) || false}
                            >
                                Start Processing
                            </Button>
                        </div>
                    </Card>
                )}
            </div>
        </div>
    );
}

