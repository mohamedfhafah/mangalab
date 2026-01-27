import { describe, expect, it } from 'vitest';
import { segmentPagePanels } from './panel-segmentation';

const ONE_PX_PNG =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMB/6XbOn8AAAAASUVORK5CYII=';

describe('segmentPagePanels', () => {
    it('returns a single panel for a simple image', async () => {
        const panels = await segmentPagePanels(ONE_PX_PNG);
        expect(panels).toHaveLength(1);
        expect(panels[0].geometry.unit).toBe('px');
        expect(panels[0].geometry.width).toBe(1);
        expect(panels[0].geometry.height).toBe(1);
    });
});
