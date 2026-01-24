import 'server-only';

export interface DetectionResult {
    characters: string[];       // Names of detected characters
    sceneContext: SceneContext;
    confidence: number;
}

export interface SceneContext {
    lighting: 'day' | 'night' | 'sunset' | 'dawn' | 'indoor' | 'artificial';
    environment: 'outdoor' | 'indoor' | 'underwater' | 'space' | 'abstract';
    mood: 'normal' | 'flashback' | 'dream' | 'intense' | 'calm';
}
