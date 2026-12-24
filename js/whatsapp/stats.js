/**
 * ============================================================================
 * WhatsApp analytics drawer
 * ============================================================================
 * Thin binding of the shared stats panel to this viewer's element ids.
 * ============================================================================
 */
import { renderStatsPanel } from "../shared/stats-panel.js?v=1.11.0";
import { state } from "./state.js?v=1.11.0";

/** Repaints the totals, sender bars and emoji grid from `state`. */
export function generateStats() {
    renderStatsPanel({
        ids: { total: "stat-total", media: "stat-media", empty: "stats-empty", grid: "emoji-grid" },
        stats: {
            messageCount: state.messageOnlyCount,
            mediaCount: state.mediaCount,
            emojiStats: state.emojiStats
        },
        noun: "chat"
    });
}
