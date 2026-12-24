/**
 * ============================================================================
 * Instagram message list rendering
 * ============================================================================
 * Paints the virtual window of `igState.filteredMessages` into
 * #ig-message-list — bubbles with reactions, shared links and media — and
 * keeps the window in step with scrolling. Also produces the normalised
 * message list the HTML export consumes.
 * ============================================================================
 */
import { $, escapeAttribute, escapeHtml } from "../shared/dom.js?v=1.11.0";
import { colorForName, senderColorStyle } from "../shared/colors.js?v=1.11.0";
import { releaseOffscreenMediaUrls } from "../shared/media-urls.js?v=1.11.0";
import { describeReactionGroup, groupReactions } from "../shared/reactions.js?v=1.11.0";
import { closeReactionPopover } from "./reactions.js?v=1.11.0";
import { buildMaskedRichText, buildRichText, highlightOutsideTags, initialsFor, maskTextForSharing, maskUrlLabel, safeHttpUrl } from "../shared/text.js?v=1.11.0";
import {
    clampRenderRange,
    createBottomPin,
    paginateOnScroll,
    syncScrollLatestButton,
    tailRange
} from "../shared/virtual-list.js?v=1.11.0";
import { IG_BATCH_SIZE, IG_MAX_RENDERED, igState } from "./state.js?v=1.11.0";
import { lazyMedia, voice } from "./media.js?v=1.11.0";
import { closeMenu } from "./ui.js?v=1.11.0";
import { formatDateLabel, formatMessageTime } from "./format.js?v=1.11.0";
import { renderVoiceNote } from "../shared/voice-note.js?v=1.11.0";
import { display } from "./anonymize.js?v=1.11.0";
import { shareKindOf } from "./parser.js?v=1.11.0";

export const getColor = (name) => colorForName(name, igState.colorMap);

/** A silence this long gets a time of its own between the messages. */
const TIME_GAP_MS = 60 * 60 * 1000;

// ── Main render ─────────────────────────────────────────────────────────────

export function renderChatList() {
    const list = $("ig-message-list");
    if (!list) return;

    clampRenderRange(igState, IG_MAX_RENDERED);
    // Its pill is about to be replaced.
    closeReactionPopover();
    lazyMedia.disconnect();
    releaseOffscreenMediaUrls(igState);

    const isGroup = Object.keys(igState.senderStats).length > 2;
    let html = "";

    for (let i = igState.renderRange.start; i < igState.renderRange.end; i++) {
        const item = igState.filteredMessages[i];
        if (!item) continue;

        if (item.type === "date") {
            html += `<div class="system-msg sticky-date" id="${item.id}">${escapeHtml(formatDateLabel(item.ts, igState.settings))}</div>`;
        } else if (item.type === "system") {
            html += `<div class="system-msg ig-event" id="${item.id}" dir="auto">${highlight(escapeHtml(display.text(item.content)))}</div>`;
        } else {
            // Neighbours come from the list, not the window, so a run looks the
            // same wherever the window happens to begin.
            const previous = igState.filteredMessages[i - 1];
            const next = igState.filteredMessages[i + 1];
            if (startsAfterGap(previous, item)) html += `<div class="ig-time-divider" aria-hidden="true">${escapeHtml(formatMessageTime(item.ts, igState.settings))}</div>`;
            html += renderMessageRow(item, { isFirst: !sameRun(previous, item), isLast: !sameRun(item, next), isGroup });
        }
    }

    list.innerHTML = html;
    syncFocusedSearchResult();
    voice.sync();
    lazyMedia.hydrate();
    syncScrollLatest();
}

const startsAfterGap = (previous, item) => !previous || previous.type === "date" || item.ts - (previous.ts || 0) > TIME_GAP_MS;

/** Whether two neighbours belong to one unbroken run by the same person. */
export function sameRun(first, second) {
    return first?.type === "msg" && second?.type === "msg" && first.sender === second.sender && !startsAfterGap(first, second);
}

/**
 * One bubble. A run by one person joins up: the sender's name (groups only)
 * sits on its first bubble and their avatar beside its last. The time isn't
 * in the bubble; it shows beside it on hover, focus or tap.
 */
function renderMessageRow(item, { isFirst, isLast, isGroup }) {
    const rowClass = [
        "msg-row", item.isMe ? "sent" : "received",
        isFirst && "run-first", isLast && "run-last",
        item.id === igState.flashMessageId && "msg-flash"
    ].filter(Boolean).join(" ");

    const senderHtml = isGroup && igState.settings.showSenderNames && !item.isMe && isFirst
        ? `<div class="sender" dir="auto">${highlight(escapeHtml(display.name(item.sender)))}</div>`
        : "";
    const avatarHtml = !item.isMe && isLast
        ? `<span class="ig-avatar" style="${senderColorStyle(getColor(item.sender))}" aria-hidden="true">${escapeHtml(initialsFor(display.name(item.sender)))}</span>`
        : "";
    const textHtml = item.text ? `<div class="msg-text" dir="auto">${linkifyAndHighlight(item.text)}</div>` : "";
    const mediaHtml = item.mediaItems.length ? renderMediaStack(item.mediaItems) : "";
    const shareHtml = item.shareLink || item.shareText ? renderShare(item) : "";
    const reactionsHtml = item.reactions.length ? renderReactions(item) : "";
    // A photo or a card is its own shape; a bubble around it is only a frame.
    const bare = !item.text && (mediaHtml || shareHtml) ? " is-bare" : "";

    return `
      <article class="${rowClass}${reactionsHtml ? " has-reactions" : ""}" id="${item.id}">
        ${senderHtml}${avatarHtml}
        <div class="bubble${bare}">${textHtml}${mediaHtml}${shareHtml}<time class="ig-time">${escapeHtml(formatMessageTime(item.ts, igState.settings))}</time></div>${reactionsHtml}
      </article>`;
}

/** Tapping a bubble shows its time; touch screens have no hover. */
export function toggleMessageTime(event) {
    const bubble = event.target.closest(".bubble");
    if (!bubble || event.target.closest("a, button, video, [role=slider]") || !window.getSelection()?.isCollapsed) return;
    const row = bubble.closest(".msg-row");
    const shown = row.classList.contains("is-time-shown");
    row.parentElement.querySelectorAll(".is-time-shown").forEach((other) => other.classList.remove("is-time-shown"));
    row.classList.toggle("is-time-shown", !shown);
}

const SHARE_LABELS = { reel: "Reel", post: "Post", video: "Video", story: "Story" };
const SHARE_ICONS = { reel: "ph-film-reel", post: "ph-image-square", video: "ph-video", story: "ph-circle-dashed" };

/**
 * A shared link. Reels, posts, IGTV and stories get a cover-style card: the
 * export carries no thumbnail for them, and fetching one from Instagram
 * would send the chat's links off the device, so the cover is drawn here
 * (kind, owner, caption). On screen the link keeps its real target; only the
 * visible caption, owner and URL are masked — masking the href too left a
 * dead link.
 */
function renderShare(item) {
    const href = safeHttpUrl(item.shareLink);
    const kind = href ? shareKindOf(href) : "";
    if (kind) {
        const owner = item.shareOwner ? display.text(`@${item.shareOwner}`) : "";
        const caption = display.text(item.shareText) || "";
        return `<a class="ig-share-card ig-share-${kind}" href="${escapeAttribute(href)}" target="_blank" rel="noopener noreferrer">
            <span class="ig-share-cover" aria-hidden="true"><i class="ph-fill ${SHARE_ICONS[kind]}"></i></span>
            <span class="ig-share-body">
                <span class="ig-share-kind"><i class="ph-fill ph-instagram-logo" aria-hidden="true"></i> ${SHARE_LABELS[kind]}</span>
                ${owner ? `<strong class="ig-share-owner" dir="auto">${highlight(escapeHtml(owner))}</strong>` : ""}
                ${caption ? `<span class="ig-share-caption" dir="auto">${highlight(escapeHtml(caption))}</span>` : ""}
                <span class="ig-share-open">Open on Instagram <i class="ph ph-arrow-square-out" aria-hidden="true"></i></span>
            </span>
        </a>`;
    }
    const label = highlight(escapeHtml(display.text(item.shareText) || (item.shareLink ? maskUrlLabel(item.shareLink, display.fileName) : "")));
    const body = href
        ? `<a href="${escapeAttribute(href)}" target="_blank" rel="noopener noreferrer">${label}</a>`
        : `<span>${label}</span>`;
    return `<div class="ig-share-link"><i class="ph ph-link-simple"></i>${body}</div>`;
}

/**
 * A shared post's link and caption for the HTML export. A link Anonymize had
 * to mask (a name or number in the URL) can't be kept in a file meant for
 * sharing, so the export shows it as text rather than linking it.
 */
function shownShare(item) {
    const link = display.text(item.shareLink) || null;
    const text = display.text(item.shareText) || null;
    if (link && link !== item.shareLink) return { link: null, text: text || link };
    return { link, text };
}

// ── Text ────────────────────────────────────────────────────────────────────

/**
 * Raw text → links (no WhatsApp-style formatting markers), then the search
 * highlight. In Anonymize mode the visible text is masked but a link keeps
 * its real target.
 */
export function linkifyAndHighlight(text) {
    const html = display.isOn()
        ? buildMaskedRichText(text || "", { formatting: false, mask: display.text, maskUrl: display.fileName })
        : buildRichText(escapeHtml(text || ""), { formatting: false });
    return highlight(html);
}

function highlight(html) {
    const query = $("ig-live-search")?.value.trim();
    return query ? highlightOutsideTags(html, query) : html;
}

// ── Media cards ─────────────────────────────────────────────────────────────

function renderMediaStack(items) {
    return `<div class="msg-media-stack">${items.map(renderMediaItem).join("")}</div>`;
}

function renderMediaItem(item) {
    const name = display.fileName(item.name);
    if (item.status === "missing") {
        return `<div class="media-missing"><i class="ph ph-paperclip" aria-hidden="true"></i><span><strong dir="auto">${highlight(escapeHtml(name || "Missing media"))}</strong><small>Not in this export</small></span></div>`;
    }

    const media = igState.mediaStore.get(item.id);
    const url = media?.url || "";
    const loaded = Boolean(media?.hasLoaded && url);
    // Already-decoded media gets its src straight away; the rest waits for
    // the lazy loader (see shared/lazy-media.js).
    const srcAttr = loaded ? `src="${escapeAttribute(url)}" class="loaded"` : `data-lazy-media="${item.id}"`;

    if (item.kind === "image" || item.kind === "sticker") {
        const cls = item.kind === "sticker" ? "media-sticker" : "media-image";
        return `<button class="media-button ${cls}" type="button" data-open-media="${item.id}"><img ${srcAttr} data-media-id="${item.id}" alt="${escapeAttribute(name)}" loading="lazy" decoding="async"></button>`;
    }

    if (item.kind === "video") {
        const placeholder = loaded ? "" : `<div class="media-placeholder" aria-hidden="true"><i class="ph-fill ph-play-circle"></i></div>`;
        return `<div class="media-video">${placeholder}<video controls playsinline preload="metadata" ${srcAttr} data-media-id="${item.id}"></video></div>`;
    }

    if (item.kind === "audio") {
        return renderVoiceNote(item, { media, name });
    }

    return `<div class="media-doc"><div class="media-doc-head"><i class="ph-fill ph-file"></i><div><strong>${highlight(escapeHtml(name))}</strong></div></div><div class="media-doc-actions"><button type="button" class="media-doc-link" data-open-media="${item.id}">Preview</button><button type="button" class="media-doc-link" data-download-media="${item.id}">Download</button></div></div>`;
}

/** Pills shown before the rest fold into a "+N" pill. */
export const MAX_REACTION_PILLS = 5;

/**
 * The pill row under a bubble: one button per emoji (❤ and ❤️ are one),
 * most-used first, with a count. Tapping one lists who reacted (see
 * reactions.js). A message with many different reactions shows the first few
 * and a "+N" pill that lists them all. Names go through Anonymize.
 */
function renderReactions(item) {
    const groups = groupReactions(item.reactions, display.name);
    if (!groups.length) return "";
    const folded = groups.length > MAX_REACTION_PILLS + 1;
    const visible = folded ? groups.slice(0, MAX_REACTION_PILLS) : groups;
    const pills = visible.map((group, index) => `<button type="button" class="ig-reaction" data-reaction-group="${index}" aria-haspopup="dialog" aria-expanded="false" aria-label="${escapeAttribute(describeReactionGroup(group))}"><span class="ig-reaction-emoji" aria-hidden="true">${escapeHtml(group.emoji)}</span>${group.count > 1 ? `<small aria-hidden="true">${group.count}</small>` : ""}</button>`).join("");
    const rest = folded ? groups.slice(MAX_REACTION_PILLS) : [];
    const more = rest.length
        ? `<button type="button" class="ig-reaction ig-reaction-more" data-reaction-group="all" aria-haspopup="dialog" aria-expanded="false" aria-label="${escapeAttribute(`${rest.length} more kinds of reaction; show everyone who reacted`)}">+${rest.length}</button>`
        : "";
    const total = groups.reduce((sum, group) => sum + group.count, 0);
    return `<div class="ig-reactions" role="group" aria-label="${total} ${total === 1 ? "reaction" : "reactions"}" data-reactions-for="${item.id}">${pills}${more}</div>`;
}

// ── Export ──────────────────────────────────────────────────────────────────

/**
 * Builds a normalised list of all parsed messages for the HTML export. Reads
 * from igState.filteredMessages so the export includes every message, not
 * just the virtual-scroll window — and never re-parses the raw file.
 */
export function collectExportMessages() {
    return igState.filteredMessages.map((item) => {
        if (item.type === "date") {
            return { type: "date", label: formatDateLabel(item.ts, igState.settings) };
        }
        if (item.type === "system") {
            return { type: "system", text: exportText(item.content) };
        }
        return {
            type: "msg",
            sender: display.name(item.sender),
            time: formatMessageTime(item.ts, igState.settings),
            isMe: item.isMe,
            color: getColor(item.sender),
            text: exportText(item.text),
            media: (item.mediaItems || []).map((m) => ({ id: m.id, kind: m.kind, name: display.fileName(m.name) })),
            ...(({ link, text }) => ({ shareLink: link, shareText: text }))(shownShare(item)),
            // Already one per person and keyed (see shared/reactions.js); the
            // export groups them the same way. Names are masked here, so the
            // file never sees a real one.
            reactions: (item.reactions || []).map((reaction) => ({ reaction: reaction.reaction, actor: reaction.actor ? display.name(reaction.actor) : "" }))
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
    if (igState.searchPointer < 0 || !igState.searchResults.length) return;
    $(igState.searchResults[igState.searchPointer])?.querySelector(".hl")?.classList.add("focus");
}

// ── Scrolling ───────────────────────────────────────────────────────────────

export function handleViewportScroll(event) {
    const viewport = event.currentTarget;
    syncScrollLatest(viewport);
    paginateOnScroll(viewport, igState, {
        batchSize: IG_BATCH_SIZE,
        maxRendered: IG_MAX_RENDERED,
        render: renderChatList
    });
}

let bottomPin = null;

export function scrollToBottom() {
    const viewport = $("ig-viewport");
    if (!viewport) return;
    bottomPin ||= createBottomPin(viewport, $("ig-message-list"), igState);
    bottomPin.pin();
    viewport.scrollTop = viewport.scrollHeight;
    syncScrollLatest(viewport);
}

export function syncScrollLatest(viewport) {
    syncScrollLatestButton($("ig-scroll-latest"), viewport || $("ig-viewport"), igState);
}

/** Renders the newest window of messages. */
export function resetRenderToBottom() {
    igState.renderRange = tailRange(igState.filteredMessages.length, IG_MAX_RENDERED);
    renderChatList();
}

export function jumpToBottom() {
    closeMenu();
    resetRenderToBottom();
    scrollToBottom();
}
