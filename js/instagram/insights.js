/**
 * Instagram analytics: feeds the open conversation into the shared insights
 * panel, when the drawer opens.
 */
import { $ } from "../shared/dom.js?v=1.11.0";
import { buildInsights } from "../shared/insights.js?v=1.11.0";
import { createInsightsPanel } from "../shared/insights-panel.js?v=1.11.0";
import { popOverlayState } from "../shared/history.js?v=1.11.0";
import { display } from "./anonymize.js?v=1.11.0";
import { findMessageForDate } from "./date-jump-model.js?v=1.11.0";
import { localDateBounds } from "./format.js?v=1.11.0";
import { jumpToMessage } from "./search.js?v=1.11.0";
import { igState } from "./state.js?v=1.11.0";
import { closeAllDrawers, isMobileLayout, setSidebarState, showToast } from "./ui.js?v=1.11.0";

function* threadEvents(messages) {
    for (const item of messages) {
        if (item.type !== "msg") continue;
        yield { sender: item.sender, time: item.ts || null, id: item.id, text: item.text, media: item.mediaItems.length };
    }
}

const panel = createInsightsPanel({
    id: "ig-insights",
    nameFor: display.name,
    onOpenDay({ key }) {
        if (closeAllDrawers()) popOverlayState();
        if (isMobileLayout()) setSidebarState(false);
        document.dispatchEvent(new CustomEvent("chatlume:show-chat"));
        const { start, end } = localDateBounds(key);
        const match = findMessageForDate(igState.filteredMessages, start, end);
        if (match?.exact) jumpToMessage(match.id, { flash: true });
        else showToast("The people you're showing sent nothing that day", "warn");
    }
});

export function renderInsights() {
    panel.render(buildInsights(threadEvents(igState.messages)));
}

/** Keeps an open drawer in step with a new conversation or a switch of Anonymize. */
export function refreshInsights() {
    if ($("ig-stats-drawer")?.classList.contains("open")) renderInsights();
}
