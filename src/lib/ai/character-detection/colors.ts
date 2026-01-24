import 'server-only';

// Basic color palette for semantic mapping
const COLOR_NAMES: Record<string, string> = {
    '#ffffff': 'Complete White', '#000000': 'Pure Black', '#808080': 'Grey',
    '#ff0000': 'Bright Red', '#00ff00': 'Bright Green', '#0000ff': 'Bright Blue',
    '#ffff00': 'Yellow', '#00ffff': 'Cyan', '#ff00ff': 'Magenta',
    '#ffa500': 'Orange', '#800080': 'Purple', '#ffd700': 'Gold',
    '#a52a2a': 'Brown', '#ffc0cb': 'Pink', '#f5f5dc': 'Beige',
    '#000080': 'Navy', '#800000': 'Maroon', '#008000': 'Dark Green',
    '#c0c0c0': 'Silver', '#f0e68c': 'Khaki', '#d2b48c': 'Tan'
};

export function getSemanticColorName(hex: string): string {
    if (!hex || !hex.startsWith('#')) return hex;

    const lower = hex.toLowerCase();
    if (COLOR_NAMES[lower]) return `${COLOR_NAMES[lower]} (${hex})`;

    try {
        const r = parseInt(hex.slice(1, 3), 16);
        const g = parseInt(hex.slice(3, 5), 16);
        const b = parseInt(hex.slice(5, 7), 16);

        let minDist = Infinity;
        let closestName = 'Custom Color';

        for (const [key, name] of Object.entries(COLOR_NAMES)) {
            const tr = parseInt(key.slice(1, 3), 16);
            const tg = parseInt(key.slice(3, 5), 16);
            const tb = parseInt(key.slice(5, 7), 16);

            const dist = Math.sqrt((r - tr) ** 2 + (g - tg) ** 2 + (b - tb) ** 2);
            if (dist < minDist) {
                minDist = dist;
                closestName = name;
            }
        }
        return `${closestName}ish (${hex})`;
    } catch {
        return hex;
    }
}
