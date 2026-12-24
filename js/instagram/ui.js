/**
 * ============================================================================
 * Instagram viewer chrome
 * ============================================================================
 * Toast, loading overlay, sidebar, header menu, drawers, the viewport error
 * state and the analytics drawer binding. Nothing here parses or renders
 * messages.
 * ============================================================================
 */
import { $, escapeHtml } from "../shared/dom.js?v=1.11.0";
import { createConfirmSheet } from "../shared/confirm-sheet.js?v=1.11.0";
import { createDrawers } from "../shared/drawers.js?v=1.11.0";
import { animateStatsIn, renderStatsPanel } from "../shared/stats-panel.js?v=1.11.0";
import { createToast } from "../shared/toast.js?v=1.11.0";
import { igState } from "./state.js?v=1.11.0";
import { display } from "./anonymize.js?v=1.11.0";

export const showToast = createToast("ig-toast");

/** The sidebar collapses into an overlay at this width (matches the CSS). */
export const isMobileLayout = () => window.innerWidth <= 800;

// ── Loading overlay ─────────────────────────────────────────────────────────

export function setLoading(on, title = "Loading", copy = "Please wait...") {
    igState.isLoading = on;
    const overlay = $("ig-processing-overlay");
    const titleEl = $("ig-processing-title");
    if (titleEl) titleEl.innerText = title;
    const copyEl = $("ig-processing-copy");
    if (copyEl) copyEl.innerText = copy;
    $("ig-load-btn")?.toggleAttribute("disabled", on);
    $("ig-drop-target")?.toggleAttribute("disabled", on);
    $("ig-my-name")?.toggleAttribute("disabled", on);
    $("ig-file-input")?.toggleAttribute("disabled", on);
    if (!overlay) return;
    if (on) {
        overlay.hidden = false;
        requestAnimationFrame(() => overlay.classList.add("open"));
        return;
    }
    overlay.classList.remove("open");
    // Matches the 0.22s fade added to .processing-overlay.
    setTimeout(() => { if (!overlay.classList.contains("open")) overlay.hidden = true; }, 260);
}

/** Lets the overlay paint before a heavy step starts. */
export function yieldToPaint() {
    return new Promise((resolve) => { requestAnimationFrame(() => setTimeout(resolve, 30)); });
}

// ── Sidebar ─────────────────────────────────────────────────────────────────

export function setSidebarState(open) {
    $("ig-sidebar")?.classList.toggle("active", open);
    $("ig-sidebar-backdrop")?.classList.toggle("active", open);
}

export function toggleSidebar() {
    setSidebarState(!$("ig-sidebar")?.classList.contains("active"));
}

// ── Header menu ─────────────────────────────────────────────────────────────

export function toggleMenu(forceOpen) {
    const menu = $("ig-header-menu");
    if (!menu) return;
    const willOpen = typeof forceOpen === "boolean" ? forceOpen : !menu.classList.contains("show");
    menu.classList.toggle("show", willOpen);
    $("ig-menu-toggle")?.setAttribute("aria-expanded", String(willOpen));
}

export function closeMenu() {
    $("ig-header-menu")?.classList.remove("show");
    $("ig-menu-toggle")?.setAttribute("aria-expanded", "false");
}

/** Clicking anywhere outside the open header menu closes it. */
export function handleDocumentClick(event) {
    const menu = $("ig-header-menu");
    if (menu?.classList.contains("show") && !menu.contains(event.target) && !$("ig-menu-toggle")?.contains(event.target)) {
        closeMenu();
    }
}

// ── Drawers ─────────────────────────────────────────────────────────────────

const drawers = createDrawers({
    onOpen(id) {
        if (id !== "ig-stats") return;
        animateStatsIn(
            [["ig-stat-total", igState.messageOnlyCount], ["ig-stat-media", igState.mediaCount]],
            "#ig-insights .progress-val"
        );
    }
});
export const { init: initDrawers, open: openDrawer, close: closeDrawer, dismiss: dismissDrawer, closeAll: closeAllDrawers } = drawers;

const confirmSheet = createConfirmSheet("ig-confirm-sheet", "ig-confirm");
export const askConfirm = confirmSheet.ask;
export const resolveConfirmSheet = confirmSheet.settle;

// ── Stats ───────────────────────────────────────────────────────────────────

/** Repaints the analytics drawer from `igState`. */
export function generateStats() {
    renderStatsPanel({
        ids: { total: "ig-stat-total", media: "ig-stat-media", empty: "ig-stats-empty", grid: "ig-emoji-grid" },
        stats: {
            messageCount: igState.messageOnlyCount,
            mediaCount: igState.mediaCount,
            emojiStats: igState.emojiStats
        },
        noun: "conversation"
    });
}

// ── Viewport states ─────────────────────────────────────────────────────────

let pristineEmptyStateHtml = null;

/** Puts the placeholder shipped in the HTML back on screen. */
export function restoreEmptyState() {
    const emptyEl = $("ig-empty-state");
    if (!emptyEl) return;
    pristineEmptyStateHtml ??= emptyEl.innerHTML;
    emptyEl.innerHTML = pristineEmptyStateHtml;
    emptyEl.classList.remove("hidden");
}

/** "Couldn't load / parse this file" with a link to the export guide. */
export function showErrorState(title, message) {
    const emptyEl = $("ig-empty-state");
    if (!emptyEl) {
        showToast(message, "error");
        return;
    }
    emptyEl.innerHTML = `
        <div class="illustration"><i class="ph-duotone ph-warning-circle" style="color:#f5a623"></i></div>
        <h2 style="color:var(--text-primary)">${escapeHtml(title)}</h2>
        <p style="max-width:300px">${escapeHtml(message)}</p>
        <a href="how-to-export-instagram.html" style="display:inline-flex;align-items:center;gap:6px;margin-top:12px;font-size:13px;color:#C13584;text-decoration:none">
          <i class="ph ph-question"></i> How to export Instagram DMs
        </a>`;
    emptyEl.classList.remove("hidden");
}

/**
 * The thread held nothing readable: it was empty, or its file is `damaged`. `onPickAnother` (optional)
 * adds a button back to the conversation list.
 */
export function showEmptyThreadState(onPickAnother, { damaged = false } = {}) {
    const emptyEl = $("ig-empty-state");
    if (!emptyEl) return;
    emptyEl.innerHTML = `
        <div class="illustration"><i class="ph-duotone ph-file-dashed" style="color:#f5a623"></i></div>
        <h2>${damaged ? "This conversation's file is damaged" : "This conversation is empty"}</h2>
        <p style="max-width:340px">${damaged
            ? "Its message file isn't valid JSON, so nothing in it could be read. Downloading the export from Instagram again usually fixes this."
            : "It has no readable messages. Instagram sometimes includes empty folders for conversations you deleted."}</p>
        ${onPickAnother ? `<button type="button" class="empty-cta" id="ig-back-to-threads"><i class="ph ph-arrow-left"></i> Pick another conversation</button>` : ""}`;
    emptyEl.classList.remove("hidden");
    if (onPickAnother) $("ig-back-to-threads")?.addEventListener("click", onPickAnother);
}
