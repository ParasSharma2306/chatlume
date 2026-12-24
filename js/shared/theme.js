/**
 * ============================================================================
 * Light / dark theme
 * ============================================================================
 * Both viewers share one preference ("chatlume-theme" in localStorage, also
 * read by the static pages' site.js and, before first paint, by boot.js).
 * With nothing stored the viewer follows the system. Same three effects: the
 * `light-theme` body class, the toggle button's icon, and the browser's
 * theme-color meta tag. Only the toggle button differs per page, so the
 * controller takes its icon selector.
 * ============================================================================
 */
import { q } from "./dom.js?v=1.11.0";
import { readStored, removeStored, writeStored } from "./safe-storage.js?v=1.11.0";

export const THEME_STORAGE_KEY = "chatlume-theme";

/** Values for <meta name="theme-color"> so the browser chrome matches. */
const THEME_COLORS = { light: "#f0f2f5", dark: "#111b21" };

const isExplicit = (saved) => saved === "light" || saved === "dark";
const lightQuery = () => (typeof window.matchMedia === "function" ? window.matchMedia("(prefers-color-scheme: light)") : null);
const systemTheme = () => (lightQuery()?.matches ? "light" : "dark");

/** What to show for a stored preference: an explicit choice wins over the system. */
export function resolveTheme(saved, system) {
    return isExplicit(saved) ? saved : system;
}

/**
 * @param {Object} options
 * @param {string} options.iconSelector  The <i> inside the theme toggle button.
 */
export function createThemeController({ iconSelector }) {
    let activeTheme = "dark";

    function syncButton() {
        const icon = q(iconSelector);
        const themeColor = q('meta[name="theme-color"]');
        if (icon) {
            icon.className = activeTheme === "light" ? "ph ph-sun-dim" : "ph ph-moon-stars";
        }
        if (themeColor) {
            themeColor.setAttribute("content", THEME_COLORS[activeTheme]);
        }
    }

    function apply(theme) {
        activeTheme = theme;
        document.body.classList.toggle("light-theme", theme === "light");
        syncButton();
    }

    /** Applies the saved preference, or the system's, and keeps following it. */
    function applySaved() {
        apply(resolveTheme(readStored(THEME_STORAGE_KEY), systemTheme()));
        lightQuery()?.addEventListener?.("change", () => {
            if (!isExplicit(readStored(THEME_STORAGE_KEY))) apply(systemTheme());
        });
    }

    /** Switching back to what the system uses returns to following it. */
    function toggle() {
        apply(activeTheme === "light" ? "dark" : "light");
        if (activeTheme === systemTheme()) removeStored(THEME_STORAGE_KEY);
        else writeStored(THEME_STORAGE_KEY, activeTheme);
    }

    return {
        applySaved,
        toggle,
        get current() { return activeTheme; }
    };
}
