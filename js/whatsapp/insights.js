/**
 * WhatsApp analytics: feeds the open chat into the shared insights panel.
 * Computed when the drawer opens rather than on load, so a long chat never
 * waits for figures nobody asked for.
 */
import { $ } from "../shared/dom.js?v=1.11.0";
import { buildInsights } from "../shared/insights.js?v=1.11.0";
import { createInsightsPanel } from "../shared/insights-panel.js?v=1.11.0";
import { popOverlayState } from "../shared/history.js?v=1.11.0";
import { hourOf, parseTimestamp } from "../whatsapp-parser.js?v=1.11.0";
import { display } from "./anonymize.js?v=1.11.0";
import { handleDateSelection } from "./date-jump.js?v=1.11.0";
import { parseExportDateLabel } from "./format.js?v=1.11.0";
import { state } from "./state.js?v=1.11.0";
import { closeAllDrawers, isMobileLayout, setSidebarState } from "./ui.js?v=1.11.0";

/** The chat as plain events. Its dates live on the day markers above messages. */
export function* chatEvents(messages, dateOf = parseExportDateLabel) {
    let day = null;
    for (const item of messages) {
        if (item.type === "date") day = dateOf(item.content);
        if (item.type !== "msg") continue;
        const clock = parseTimestamp(item.rawTime)?.time;
        const time = day && clock
            ? new Date(day.getFullYear(), day.getMonth(), day.getDate(), hourOf(clock), Number(clock.minute) || 0, Number(clock.second) || 0).getTime()
            : null;
        // A deleted message's notice isn't something its sender wrote.
        yield { sender: item.sender, time, id: item.id, text: item.deleted ? "" : item.text, media: item.mediaItems.length };
    }
}

const panel = createInsightsPanel({
    id: "insights",
    nameFor: display.name,
    onOpenDay({ key }) {
        if (closeAllDrawers()) popOverlayState();
        if (isMobileLayout()) setSidebarState(false);
        document.dispatchEvent(new CustomEvent("chatlume:show-chat"));
        handleDateSelection(key);
    }
});

export function renderInsights() {
    panel.render(buildInsights(chatEvents(state.messages)));
}

/** Keeps an open drawer in step with a new chat or a switch of Anonymize. */
export function refreshInsights() {
    if ($("stats-drawer")?.classList.contains("open")) renderInsights();
}
