/**
 * ============================================================================
 * Sender colours
 * ============================================================================
 * Each participant gets a stable colour for their name label, chosen by
 * hashing the name so the same person looks the same on every load.
 * ============================================================================
 */

/**
 * Two values per person, because no single one is readable on both a dark and
 * a white bubble. Every pair keeps at least 4.5:1 (tests/shared.test.mjs).
 */
export const SENDER_COLORS = ["#ff7eb6", "#6cb4ff", "#ff8a7a", "#53d769", "#ffc04d", "#c99bff", "#5fd4ff", "#4fe0c0"];
export const SENDER_COLORS_LIGHT = ["#c0267e", "#0b62c4", "#b3261e", "#1b7f3b", "#9a5b00", "#7b3fb0", "#0a6c99", "#08776a"];

/**
 * Colour for `name`, memoised in `colorMap` (a plain object owned by the
 * viewer state so it resets with each chat).
 */
export function colorForName(name, colorMap) {
    if (!Object.prototype.hasOwnProperty.call(colorMap, name)) {
        let hash = 0;
        for (let index = 0; index < name.length; index += 1) {
            hash = name.charCodeAt(index) + ((hash << 5) - hash);
        }
        colorMap[name] = SENDER_COLORS[Math.abs(hash) % SENDER_COLORS.length];
    }
    return colorMap[name];
}

/** The light-theme partner of a colour from SENDER_COLORS. */
export function lightColorFor(color) {
    return SENDER_COLORS_LIGHT[SENDER_COLORS.indexOf(color)] || color;
}

/** Inline style for a name label; the stylesheet picks the value per theme. */
export const senderColorStyle = (color) => `--sender:${color};--sender-light:${lightColorFor(color)}`;
