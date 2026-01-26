import { RESOLUTIONS } from '@/config';

export type ResolutionModel = 'flash' | 'pro';

export type ResolutionOption = (typeof RESOLUTIONS)[number];

function normalizeModel(resolution: string, aiModel?: string): ResolutionModel {
    const model = (aiModel || '').toLowerCase();
    if (model === 'pro' || model === 'flash') return model;
    return resolution === 'HD' ? 'flash' : 'pro';
}

export function getResolutionOption(
    resolution: string,
    aiModel?: string
): ResolutionOption | undefined {
    const normalizedResolution = resolution.toUpperCase();
    const model = normalizeModel(normalizedResolution, aiModel);
    return RESOLUTIONS.find(option => option.value === normalizedResolution && option.model === model);
}

export function isResolutionAllowedForPlan(
    plan: string,
    resolution: string,
    aiModel?: string
): boolean {
    const normalizedPlan = plan.toUpperCase();
    const option = getResolutionOption(resolution, aiModel);
    if (!option) return false;
    return option.available.includes(normalizedPlan);
}
