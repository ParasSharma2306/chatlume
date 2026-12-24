/**
 * ============================================================================
 * Search results as a list
 * ============================================================================
 * The arrows in the search bar step through matches one at a time; this shows
 * them together, each with its sender, day and the words around the match.
 * Choosing one goes there. Shared by both viewers; only the hooks differ.
 * ============================================================================
 */
import { $, escapeHtml } from "./dom.js?v=1.11.0";
import { foldText, highlightOutsideTags } from "./text.js?v=1.11.0";

const PAGE = 100;
const BEFORE = 32;
const LENGTH = 130;

/** The part of `text` around the first match of `query`, with "…" where it was cut. */
export function snippetAround(text, query) {
    const line = String(text || "").replace(/\s+/g, " ").trim();
    const at = foldText(line).indexOf(foldText(String(query || "").trim()));
    let start = Math.max(0, at - BEFORE);
    // Begin at a word, unless the word is longer than the lead-in.
    if (start) start = Math.min(at, line.indexOf(" ", start) + 1 || start);
    const end = start + LENGTH;
    return `${start ? "…" : ""}${line.slice(start, end).trimEnd()}${end < line.length ? "…" : ""}`;
}

/**
 * @param {Object}   options
 * @param {string}   options.panelId   The list's container.
 * @param {string}   options.toggleId  The button that shows and hides it.
 * @param {Function} options.read      () → { ids, pointer, query }.
 * @param {Function} options.describe  (ids) → [{ id, sender, when, text }], in order.
 * @param {Function} options.onPick    (index) → go to that result.
 */
export function createResultsList({ panelId, toggleId, read, describe, onPick }) {
    let wanted = false;
    let shown = PAGE;
    let painted = null; // the id list on screen, so stepping only moves the marker

    function paint({ ids, query }) {
        const panel = $(panelId);
        const rows = describe(ids.slice(0, shown)).map(({ sender, when, text }, index) => `
            <li><button type="button" data-result="${index}">
                <span class="result-head"><strong dir="auto">${highlightOutsideTags(escapeHtml(sender), query)}</strong><span>${escapeHtml(when)}</span></span>
                <span class="result-text" dir="auto">${highlightOutsideTags(escapeHtml(snippetAround(text, query)), query)}</span>
            </button></li>`).join("");
        const more = ids.length > shown
            ? `<button type="button" class="result-more" data-more>Show more (${(ids.length - shown).toLocaleString()} left)</button>`
            : "";
        panel.innerHTML = `<ol aria-label="Search results">${rows}</ol>${more}`;
    }

    /** Call after anything about the search changes. */
    function sync() {
        const panel = $(panelId);
        const toggle = $(toggleId);
        if (!panel || !toggle) return;
        const search = read();
        const open = wanted && search.ids.length > 0;
        toggle.disabled = !search.ids.length;
        toggle.setAttribute("aria-expanded", String(open));
        panel.hidden = !open;
        if (!open) {
            painted = null;
            shown = PAGE;
            return;
        }
        if (painted !== search.ids) {
            if (painted) shown = PAGE;
            painted = search.ids;
            paint(search);
            panel.scrollTop = 0;
        }
        panel.querySelectorAll("[data-result]").forEach((button) => {
            if (Number(button.dataset.result) === search.pointer) {
                button.setAttribute("aria-current", "true");
                button.scrollIntoView({ block: "nearest" });
            } else {
                button.removeAttribute("aria-current");
            }
        });
    }

    function bind() {
        $(toggleId)?.addEventListener("click", () => {
            wanted = !wanted;
            sync();
            // The chat changes width around the list; stay on the same result.
            const { ids, pointer } = read();
            if (ids.length && pointer >= 0) onPick(pointer);
        });
        $(panelId)?.addEventListener("click", (event) => {
            const result = event.target.closest("[data-result]");
            if (result) {
                // On a phone the list covers the chat it just moved.
                if (window.matchMedia("(max-width: 800px)").matches) wanted = false;
                onPick(Number(result.dataset.result));
            } else if (event.target.closest("[data-more]")) {
                const from = shown;
                shown += PAGE;
                paint(read());
                $(panelId).querySelector(`[data-result="${from}"]`)?.focus();
            }
        });
    }

    return { bind, sync, close: () => { wanted = false; sync(); } };
}
