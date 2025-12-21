'use client';

import React, { useState, useCallback, useRef } from 'react';
import { Upload, File as FileIcon, Image as ImageIcon, X, AlertCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface UploadedFile {
    id: string;
    file: File;
    preview?: string;
    status: 'pending' | 'uploading' | 'success' | 'error';
    error?: string;
    pageCount?: number;
}

interface FileUploadProps {
    onFilesChange: (files: UploadedFile[]) => void;
    maxFiles?: number;
    maxSize?: number; // in bytes
    accept?: string;
    multiple?: boolean;
}

export function FileUpload({
    onFilesChange,
    maxFiles = 10,
    maxSize = 50 * 1024 * 1024, // 50MB default
    accept = '.pdf,image/*',
    multiple = true,
}: FileUploadProps) {
    const [files, setFiles] = useState<UploadedFile[]>([]);
    const [isDragging, setIsDragging] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const generateId = () => Math.random().toString(36).substring(2, 9);

    const createPreview = async (file: File): Promise<string | undefined> => {
        if (file.type.startsWith('image/')) {
            return URL.createObjectURL(file);
        }
        return undefined;
    };

    const processFiles = useCallback(async (newFiles: File[]) => {
        const validFiles: UploadedFile[] = [];

        for (const file of newFiles) {
            // Check max files
            if (files.length + validFiles.length >= maxFiles) {
                break;
            }

            // Check file size
            if (file.size > maxSize) {
                validFiles.push({
                    id: generateId(),
                    file,
                    status: 'error',
                    error: `File too large (max ${Math.round(maxSize / 1024 / 1024)}MB)`,
                });
                continue;
            }

            // Check file type
            const isValidType =
                file.type === 'application/pdf' ||
                file.type.startsWith('image/');

            if (!isValidType) {
                validFiles.push({
                    id: generateId(),
                    file,
                    status: 'error',
                    error: 'Invalid file type',
                });
                continue;
            }

            const preview = await createPreview(file);
            validFiles.push({
                id: generateId(),
                file,
                preview,
                status: 'pending',
            });
        }

        const updatedFiles = [...files, ...validFiles];
        setFiles(updatedFiles);
        onFilesChange(updatedFiles);
    }, [files, maxFiles, maxSize, onFilesChange]);

    const handleDrop = useCallback(
        async (e: React.DragEvent) => {
            e.preventDefault();
            setIsDragging(false);

            const droppedFiles = Array.from(e.dataTransfer.files);
            await processFiles(droppedFiles);
        },
        [processFiles]
    );

    const handleDragOver = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(true);
    }, []);

    const handleDragLeave = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(false);
    }, []);

    const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files) {
            const selectedFiles = Array.from(e.target.files);
            await processFiles(selectedFiles);
        }
        // Reset input
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
    };

    const removeFile = (id: string) => {
        const updated = files.filter((f) => f.id !== id);
        // Revoke preview URL
        const removed = files.find((f) => f.id === id);
        if (removed?.preview) {
            URL.revokeObjectURL(removed.preview);
        }
        setFiles(updated);
        onFilesChange(updated);
    };

    const clearAll = () => {
        files.forEach((f) => {
            if (f.preview) {
                URL.revokeObjectURL(f.preview);
            }
        });
        setFiles([]);
        onFilesChange([]);
    };

    const formatFileSize = (bytes: number): string => {
        if (bytes === 0) return '0 B';
        const k = 1024;
        const sizes = ['B', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
    };

    return (
        <div className="w-full space-y-4">
            {/* Drop Zone */}
            <div
                className={cn(
                    "relative border-2 border-dashed border-white/10 rounded-xl p-8 transition-all px-4 py-12 flex flex-col items-center justify-center text-center cursor-pointer group",
                    isDragging
                        ? "border-primary bg-primary/5"
                        : "hover:border-white/20 hover:bg-white/5 active:scale-[0.99]"
                )}
                onDrop={handleDrop}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onClick={() => fileInputRef.current?.click()}
            >
                <div className={cn(
                    "w-12 h-12 rounded-full flex items-center justify-center mb-4 transition-colors",
                    isDragging ? "bg-primary/20 text-primary" : "bg-white/5 text-muted-foreground group-hover:text-white"
                )}>
                    <Upload size={24} />
                </div>

                <p className="text-lg font-medium mb-1 group-hover:text-primary transition-colors">
                    {isDragging ? 'Drop files here' : 'Glissez-déposez vos fichiers ici'}
                </p>
                <p className="text-sm text-muted-foreground mb-4">
                    ou cliquez pour parcourir
                </p>
                <div className="flex items-center gap-2 text-xs text-muted-foreground/60 border-t border-white/5 pt-4">
                    <span>PDF ou Images (PNG, JPG, WebP)</span>
                    <span>•</span>
                    <span>Max {Math.round(maxSize / 1024 / 1024)}MB</span>
                </div>

                <input
                    ref={fileInputRef}
                    type="file"
                    multiple={multiple}
                    accept={accept}
                    onChange={handleFileSelect}
                    className="hidden"
                />
            </div>

            {/* File List */}
            {files.length > 0 && (
                <div className="space-y-3 animate-in slide-in-from-top-2 duration-300">
                    <div className="flex items-center justify-between text-sm text-muted-foreground px-1">
                        <span>{files.length} fichier(s) sélectionné(s)</span>
                        <button
                            onClick={clearAll}
                            className="text-primary hover:underline text-xs"
                        >
                            Tout effacer
                        </button>
                    </div>

                    <div className="space-y-2">
                        {files.map((file) => (
                            <div
                                key={file.id}
                                className={cn(
                                    "flex items-center gap-3 p-3 bg-zinc-900/50 border border-white/5 rounded-lg group",
                                    file.status === 'error' && "border-red-500/20 bg-red-500/5"
                                )}
                            >
                                <div className="w-10 h-10 rounded bg-white/5 flex-shrink-0 flex items-center justify-center overflow-hidden border border-white/5">
                                    {file.preview ? (
                                        <img src={file.preview} alt={`Preview of ${file.file.name}`} className="w-full h-full object-cover" />
                                    ) : (
                                        <span className="text-muted-foreground">
                                            {file.file.type === 'application/pdf' ? <FileIcon size={16} /> : <ImageIcon size={16} />}
                                        </span>
                                    )}
                                </div>

                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2 mb-0.5">
                                        <span className="text-sm font-medium truncate block text-white/90">{file.file.name}</span>
                                        {file.status === 'error' && <AlertCircle size={12} className="text-red-500 flex-shrink-0" />}
                                    </div>
                                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                        <span>{formatFileSize(file.file.size)}</span>
                                        {file.pageCount && <span>• {file.pageCount} pages</span>}
                                        {file.error && <span className="text-red-400">• {file.error}</span>}
                                    </div>
                                </div>

                                <button
                                    onClick={() => removeFile(file.id)}
                                    className="p-2 text-muted-foreground hover:text-red-400 hover:bg-red-500/10 rounded-md transition-all opacity-0 group-hover:opacity-100"
                                    aria-label="Remove file"
                                >
                                    <X size={16} />
                                </button>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}

export default FileUpload;
