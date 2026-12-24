/**
 * ============================================================================
 * WhatsApp message list rendering
 * ============================================================================
 * Paints the virtual window of `state.filteredMessages` into #message-list
 * as WhatsApp-style bubbles, and keeps the window in step with scrolling.
 * Also produces the normalised message list the HTML export consumes.
 * ============================================================================
 */
import { $, escapeAttribute, escapeHtml } from "../shared/dom.js?v=1.11.0";
import { colorForName, senderColorStyle } from "../shared/colors.js?v=1.11.0";
import { formatBytes, labelForMediaKind } from "../shared/media-types.js?v=1.11.0";
import { buildMaskedRichText, buildRichText, highlightOutsideTags, maskTextForSharing, startsRtl } from "../shared/text.js?v=1.11.0";
import { releaseOffscreenMediaUrls } from "../shared/media-urls.js?v=1.11.0";
import {
    clampRenderRange,
    createBottomPin,
    paginateOnScroll,
    syncScrollLatestButton,
    tailRange
} from "../shared/virtual-list.js?v=1.11.0";
import { BATCH_SIZE, MAX_RENDERED_ITEMS, state } from "./state.js?v=1.11.0";
import { formatDateLabel, formatMessageTime } from "./format.js?v=1.11.0";
import { lazyMedia, voice } from "./media.js?v=1.11.0";
import { parseCall, parseLocation, parsePoll } from "./message-kind.js?v=1.11.0";
import { renderVoiceNote } from "../shared/voice-note.js?v=1.11.0";
import { display } from "./anonymize.js?v=1.11.0";
import { closeMenu } from "./ui.js?v=1.11.0";

/** Colour for a sender's name label, stable for the life of the chat. */
export const getColor = (name) => colorForName(name, state.colorMap);

/**
 * Android writes a bare "null" for things its export can't express (view-once
 * media among them), so it can't be named any more precisely than this.
 */
const NOT_EXPORTED = "Not included in the export";
const isNotExported = (text) => text === "null";

// ── Main render ─────────────────────────────────────────────────────────────

export function renderChatList() {
    const list = $("message-list");
    if (!list) return;

    clampRenderRange(state, MAX_RENDERED_ITEMS);
    lazyMedia.disconnect();
    releaseOffscreenMediaUrls(state);

    let lastSender = null;
    let html = "";

    for (let index = state.renderRange.start; index < state.renderRange.end; index += 1) {
        const item = state.filteredMessages[index];
        if (!item) continue;

        if (item.type === "date") {
            html += `<div class="system-msg sticky-date" id="${item.id}">${escapeHtml(formatDateLabel(item.rawDate || item.content))}</div>`;
            lastSender = null;
            continue;
        }

        if (item.type === "system") {
            html += `<div class="system-msg" id="${item.id}" dir="auto">${linkifyAndHighlight(item.content)}</div>`;
            lastSender = null;
            continue;
        }

        html += renderMessageRow(item, item.sender !== lastSender);
        lastSender = item.sender;
    }

    list.innerHTML = html;
    syncFocusedSearchResult();
    voice.sync();
    lazyMedia.hydrate();
    syncScrollLatest();
}

/** One bubble. `isFirst` adds the tail and (for others) the sender name. */
function renderMessageRow(item, isFirst) {
    const tailClass = isFirst ? (item.isMe ? "tail-out" : "tail-in") : "";
    const flashClass = item.id === state.flashMessageId ? "msg-flash" : "";
    const rowClass = `msg-row ${item.isMe ? "sent" : "received"} ${isFirst ? "tail" : ""} ${tailClass} ${flashClass}`.replace(/\s+/g, " ").trim();
    const senderHtml = state.settings.showSenderNames && !item.isMe && isFirst
        ? `<div class="sender" dir="auto" style="${senderColorStyle(getColor(item.sender))}">${highlightPlain(display.name(item.sender))}</div>`
        : "";

    let textHtml = "";
    if (item.text) {
        textHtml = renderSpecialText(item)
            || `<div class="msg-text${item.mediaItems.length ? "" : " has-meta"}${startsRtl(item.text) ? " is-rtl" : ""}" dir="auto">${renderMessageText(item.text)}</div>`;
    }
    const mediaHtml = item.mediaItems.length ? renderMediaStack(item.mediaItems) : "";
    const readTick = item.isMe && state.settings.showReadTicks ? '<i class="ph-bold ph-checks" style="color:#53bdeb"></i>' : "";

    return `
        <article class="${rowClass}" id="${item.id}">
            <div class="bubble">
                ${senderHtml}
                ${textHtml}
                ${mediaHtml}
                <div class="meta">
                    ${item.edited ? "<span>Edited</span>" : ""}<span>${escapeHtml(formatMessageTime(item.rawTime || item.time))}</span>
                    ${readTick}
                </div>
            </div>
        </article>
    `;
}

/** Calls, polls, places and deleted messages, or "" for ordinary text. */
function renderSpecialText(item) {
    const { text } = item;
    if (item.deleted) return renderNote("ph-prohibit", renderMessageText(text));
    if (isNotExported(text)) return renderNote("ph-eye-slash", NOT_EXPORTED);

    const call = parseCall(text);
    if (call) return renderCallCard(call);

    const poll = parsePoll(text);
    if (poll) return renderPoll(poll);

    const place = parseLocation(text);
    // In Anonymize mode a pin on a map says where someone was.
    if (place && !display.isOn()) return renderLocation(place);
    return "";
}

/** A muted line about a message that has nothing left to read. */
const renderNote = (icon, html) => `<div class="msg-text msg-note has-meta"><i class="ph ${icon}" aria-hidden="true"></i> ${html}</div>`;

function renderCallCard({ video, missed, label, detail }) {
    return `
        <div class="msg-text call-card has-meta"><i class="ph-fill ${video ? "ph-video-camera" : "ph-phone"}${missed ? " is-missed" : ""}" aria-hidden="true"></i><span>${escapeHtml(label)}${detail ? `<small>${escapeHtml(detail)}</small>` : ""}</span></div>`;
}

function renderPoll({ question, options, votes }) {
    const top = Math.max(...options.map((option) => option.votes));
    const rows = options.map((option) => {
        const share = votes ? Math.round((option.votes / votes) * 100) : 0;
        return `<li class="${option.votes && option.votes === top ? "is-top" : ""}">
            <span class="poll-option" dir="auto">${renderMessageText(option.text)}</span>
            <span class="poll-votes">${option.votes.toLocaleString()} ${option.votes === 1 ? "vote" : "votes"}</span>
            <span class="poll-bar" aria-hidden="true"><span style="width:${share}%"></span></span>
        </li>`;
    }).join("");
    return `<div class="poll-card has-meta"><strong dir="auto">${renderMessageText(question || "Poll")}</strong><ul>${rows}</ul></div>`;
}

function renderLocation({ url, latitude, longitude, live }) {
    return `<a class="location-card" href="${escapeAttribute(url)}" target="_blank" rel="noopener noreferrer">
        <i class="ph-fill ph-map-pin" aria-hidden="true"></i>
        <span><strong>${live ? "Live location" : "Location"}</strong><small>${escapeHtml(`${latitude}, ${longitude}`)}</small></span>
        <i class="ph ph-arrow-square-out" aria-hidden="true"></i>
    </a>`;
}

// ── Text ────────────────────────────────────────────────────────────────────

const currentSearchQuery = () => $("live-search")?.value.trim();

/**
 * Message body (raw text): rich text when the setting is on, else escaped +
 * highlighted. Names, numbers and emails are masked here, in Anonymize mode.
 */
export function renderMessageText(text) {
    if (state.settings.richText) {
        return linkifyAndHighlight(text);
    }

    return highlightPlain(display.text(text || ""));
}

/** Escaped text (a name, a file name) with the search highlighted. */
function highlightPlain(text) {
    return highlightOutsideTags(escapeHtml(text), currentSearchQuery());
}

/**
 * Links + formatting markers, then the search highlight over the result.
 * Takes raw text: in Anonymize mode a link keeps its real target and only
 * its visible text is masked (masking first broke links with a name in them).
 */
export function linkifyAndHighlight(text) {
    const query = currentSearchQuery();
    let html = display.isOn()
        ? buildMaskedRichText(text || "", { mask: display.text, maskUrl: display.fileName })
        : buildRichText(escapeHtml(text || ""));

    if (query) {
        html = highlightOutsideTags(html, query);
    }

    return html;
}

// ── Media cards ─────────────────────────────────────────────────────────────

function renderMediaStack(mediaItems) {
    return `
        <div class="msg-media-stack">
            ${mediaItems.map(renderMediaItem).join("")}
        </div>
    `;
}

function renderMediaItem(item) {
    const name = display.fileName(item.name);
    if (item.status === "missing") {
        const what = item.omitted ? `${name === "Media omitted" ? "Media" : name} not included` : name || "Missing attachment";
        return `<div class="media-missing"><i class="ph ph-paperclip" aria-hidden="true"></i><span><strong dir="auto">${highlightPlain(what)}</strong>${item.omitted ? "" : "<small>Not in this export</small>"}</span></div>`;
    }

    const media = state.mediaStore.get(item.id);
    const url = media?.url || "";
    const isLoaded = Boolean(media?.hasLoaded && url);
    // Already-decoded media gets its src straight away; the rest waits for
    // the lazy loader (see shared/lazy-media.js).
    const srcAttr = isLoaded ? `src="${escapeAttribute(url)}" class="loaded"` : `data-lazy-media="${item.id}"`;

    if (item.kind === "image" || item.kind === "sticker") {
        return `
            <button class="media-button media-${item.kind}" type="button" data-open-media="${item.id}">
                <img ${srcAttr} data-media-id="${item.id}" alt="${escapeAttribute(name)}" loading="lazy" decoding="async">
            </button>
        `;
    }

    if (item.kind === "video") {
        const placeholder = isLoaded ? "" : `<div class="media-placeholder" aria-hidden="true"><i class="ph-fill ph-play-circle"></i></div>`;
        return `
            <div class="media-video">
                ${placeholder}
                <video controls playsinline preload="metadata" ${srcAttr} data-media-id="${item.id}"></video>
            </div>
        `;
    }

    if (item.kind === "audio") {
        return renderVoiceNote(item, { media, name });
    }

    return `
        <div class="media-doc">
            <div class="media-doc-head">
                <i class="ph-fill ph-file"></i>
                <div>
                    <strong>${highlightPlain(name)}</strong>
                    <span>${labelForMediaKind(item.kind)}${item.size ? ` • ${formatBytes(item.size)}` : ""}</span>
                </div>
            </div>
            <div class="media-doc-actions">
                <button type="button" class="media-doc-link" data-open-media="${item.id}">Preview</button>
                <button type="button" class="media-doc-link" data-download-media="${item.id}">Download</button>
            </div>
        </div>
    `;
}

// ── Export ──────────────────────────────────────────────────────────────────

/**
 * Builds a normalised, theme-agnostic list of all parsed messages for the
 * HTML export. Reads from state.filteredMessages (the source of the rendered
 * DOM) so the export includes every message, not just the virtual-scroll
 * window — and never re-parses the raw file. Names, text and attachment names
 * go through `display`, so an export made in Anonymize mode carries no
 * original names or numbers.
 */
export function collectExportMessages() {
    return state.filteredMessages.map((item) => {
        if (item.type === "date") {
            return { type: "date", label: formatDateLabel(item.rawDate || item.content) };
        }
        if (item.type === "system") {
            return { type: "system", text: exportText(item.content) };
        }
        return {
            type: "msg",
            sender: display.name(item.sender),
            time: formatMessageTime(item.rawTime || item.time),
            isMe: item.isMe,
            color: getColor(item.sender),
            text: isNotExported(item.text) ? NOT_EXPORTED : exportText(item.text),
            note: Boolean(item.deleted) || isNotExported(item.text),
            edited: Boolean(item.edited),
            media: (item.mediaItems || []).map((media) => ({ id: media.id, kind: media.kind, name: display.fileName(media.name) }))
        };
    });
}

/** Message text for the export: masked, and never a link to a half-masked URL. */
function exportText(text) {
    if (!text || !display.isOn()) return text;
    return maskTextForSharing(text, { mask: display.text, maskUrl: display.fileName });
}

// ── Search focus ────────────────────────────────────────────────────────────

/** Marks the current search hit's highlight as the focused one. */
export function syncFocusedSearchResult() {
    if (state.searchPointer < 0 || !state.searchResults.length) return;
    const current = $(state.searchResults[state.searchPointer]);
    current?.querySelector(".hl")?.classList.add("focus");
}

// ── Scrolling ───────────────────────────────────────────────────────────────

export function handleViewportScroll(event) {
    const viewport = event.currentTarget;
    syncScrollLatest(viewport);
    paginateOnScroll(viewport, state, {
        batchSize: BATCH_SIZE,
        maxRendered: MAX_RENDERED_ITEMS,
        render: renderChatList
    });
}

let bottomPin = null;

export function scrollToBottom() {
    const viewport = $("viewport");
    if (viewport) {
        bottomPin ||= createBottomPin(viewport, $("message-list"), state);
        bottomPin.pin();
        viewport.scrollTop = viewport.scrollHeight;
        syncScrollLatest(viewport);
    }
}

export function syncScrollLatest(viewport) {
    syncScrollLatestButton($("scroll-latest"), viewport || $("viewport"), state);
}

/** Renders the newest window of messages. */
export function resetRenderToBottom() {
    state.renderRange = tailRange(state.filteredMessages.length, MAX_RENDERED_ITEMS);
    renderChatList();
}

export function jumpToBottom() {
    closeMenu();
    resetRenderToBottom();
    scrollToBottom();
}
