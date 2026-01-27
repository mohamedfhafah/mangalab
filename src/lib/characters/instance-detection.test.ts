import { describe, expect, it } from 'vitest';
import { buildDefaultAppearance } from './instance-detection';

const geometry = {
    x: 0,
    y: 0,
    width: 1,
    height: 1,
    unit: 'ratio' as const,
};

describe('buildDefaultAppearance', () => {
    it('builds an appearance from panel geometry', () => {
        const appearance = buildDefaultAppearance({
            id: 'panel-1',
            geometry,
            cropUrl: 'https://example.com/panel.png',
        });

        expect(appearance).not.toBeNull();
        expect(appearance?.bbox.width).toBe(1);
        expect(appearance?.status).toBe('UNKNOWN');
        expect(appearance?.cropUrl).toBe('https://example.com/panel.png');
    });

    it('returns null for invalid geometry', () => {
        const appearance = buildDefaultAppearance({
            id: 'panel-2',
            geometry: { x: 'bad' },
        });

        expect(appearance).toBeNull();
    });
});
