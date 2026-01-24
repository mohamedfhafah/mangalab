'use client';

import { useState } from 'react';
import ConfirmModal from '@/components/ui/ConfirmModal';
import { MoreVertical, Edit2, Copy, Trash2, Check, X, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { createLogger } from '@/lib/utils/logger';

const logger = createLogger('project-actions');

interface Project {
    id: string;
    name: string;
    status: string;
}

interface ProjectActionsProps {
    project: Project;
    onDeleted: (id: string) => void;
    onRenamed: (id: string, newName: string) => void;
}

export default function ProjectActions({ project, onDeleted, onRenamed }: ProjectActionsProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [isRenaming, setIsRenaming] = useState(false);
    const [newName, setNewName] = useState(project.name);
    const [isLoading, setIsLoading] = useState(false);
    const [showDeleteModal, setShowDeleteModal] = useState(false);

    const handleRename = async () => {
        if (!newName.trim() || newName === project.name) {
            setIsRenaming(false);
            return;
        }

        setIsLoading(true);
        try {
            const res = await fetch(`/api/projects/${project.id}/rename`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: newName.trim() }),
            });

            if (res.ok) {
                onRenamed(project.id, newName.trim());
                setIsRenaming(false);
            }
        } catch (error) {
            logger.error('Rename failed', error);
        } finally {
            setIsLoading(false);
        }
    };

    const handleDuplicate = async () => {
        setIsLoading(true);
        setIsOpen(false);
        try {
            const res = await fetch(`/api/projects/${project.id}/duplicate`, {
                method: 'POST',
            });

            if (res.ok) {
                window.location.reload();
            }
        } catch (error) {
            logger.error('Duplicate failed', error);
        } finally {
            setIsLoading(false);
        }
    };

    const handleDelete = async () => {
        setIsLoading(true);
        setShowDeleteModal(false);
        setIsOpen(false);
        try {
            const res = await fetch(`/api/projects/${project.id}`, {
                method: 'DELETE',
            });

            if (res.ok) {
                onDeleted(project.id);
            }
        } catch (error) {
            logger.error('Delete failed', error);
        } finally {
            setIsLoading(false);
        }
    };

    if (isRenaming) {
        return (
            <div className="flex items-center gap-1">
                <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter') handleRename();
                        if (e.key === 'Escape') setIsRenaming(false);
                    }}
                    autoFocus
                    disabled={isLoading}
                    className="flex-1 min-w-[120px] px-2 py-1 text-sm bg-background/50 border border-input rounded focus:outline-none focus:ring-1 focus:ring-primary"
                />
                <button
                    onClick={handleRename}
                    disabled={isLoading}
                    className="p-1 hover:bg-green-500/10 hover:text-green-500 rounded transition-colors"
                >
                    <Check size={14} />
                </button>
                <button
                    onClick={() => setIsRenaming(false)}
                    disabled={isLoading}
                    className="p-1 hover:bg-destructive/10 hover:text-destructive rounded transition-colors"
                >
                    <X size={14} />
                </button>
            </div>
        );
    }

    return (
        <div className="relative">
            <button
                className={cn(
                    "flex items-center justify-center w-8 h-8 rounded-lg transition-all duration-200",
                    "bg-card/90 backdrop-blur-sm border border-border shadow-lg",
                    "text-muted-foreground hover:text-foreground hover:bg-card",
                    "focus:outline-none focus:ring-2 focus:ring-primary/30",
                    isOpen && "bg-card text-foreground ring-2 ring-primary/30"
                )}
                onClick={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    setIsOpen(!isOpen);
                }}
                disabled={isLoading}
            >
                {isLoading ? (
                    <Loader2 size={16} className="animate-spin" />
                ) : (
                    <MoreVertical size={18} />
                )}
            </button>

            {isOpen && (
                <>
                    <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
                    <div className="absolute right-0 top-full mt-1 w-40 z-50 overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-lg animate-in fade-in zoom-in-95 duration-200">
                        <div className="p-1">
                            <button
                                className="relative flex w-full cursor-pointer select-none items-center gap-2 rounded-lg px-2 py-1.5 text-sm outline-none hover:bg-accent hover:text-accent-foreground transition-colors"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setIsOpen(false);
                                    setIsRenaming(true);
                                    setNewName(project.name);
                                }}
                            >
                                <Edit2 size={14} />
                                Rename
                            </button>
                            <button
                                className="relative flex w-full cursor-pointer select-none items-center gap-2 rounded-lg px-2 py-1.5 text-sm outline-none hover:bg-accent hover:text-accent-foreground transition-colors"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    handleDuplicate();
                                }}
                            >
                                <Copy size={14} />
                                Duplicate
                            </button>
                            <div className="my-1 h-px bg-muted" />
                            <button
                                className="relative flex w-full cursor-pointer select-none items-center gap-2 rounded-lg px-2 py-1.5 text-sm outline-none text-destructive hover:bg-destructive/10 transition-colors"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setIsOpen(false);
                                    setShowDeleteModal(true);
                                }}
                            >
                                <Trash2 size={14} />
                                Delete
                            </button>
                        </div>
                    </div>
                </>
            )}

            <ConfirmModal
                isOpen={showDeleteModal}
                onClose={() => setShowDeleteModal(false)}
                onConfirm={handleDelete}
                title="Delete Project"
                message={`Are you sure you want to delete "${project.name}"? This action cannot be undone and all pages will be permanently removed.`}
                confirmText="Delete"
                cancelText="Cancel"
                variant="danger"
                isLoading={isLoading}
            />
        </div>
    );
}
