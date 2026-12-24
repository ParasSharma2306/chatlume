/**
 * ============================================================================
 * Instagram export parsing
 * ============================================================================
 * Reads the "Download Your Data" JSON archive: finds conversation folders,
 * indexes their media files, and turns `message_N.json` records into the
 * message objects the renderer consumes. Pure where possible — the folder
 * and message helpers are covered by tests/instagram.test.mjs.
 * ============================================================================
 */
import { countEmojis } from "../shared/emoji.js?v=1.11.0";
import { baseName, detectMediaType } from "../shared/media-types.js?v=1.11.0";
import { tailRange } from "../shared/virtual-list.js?v=1.11.0";
import { initialsFor } from "../shared/text.js?v=1.11.0";
import { normalizeReactions } from "../shared/reactions.js?v=1.11.0";
import { fixMojibake } from "./mojibake.js?v=1.11.0";
import { formatDateLabel, formatMessageTime } from "./format.js?v=1.11.0";
import { IG_MAX_RENDERED, igState } from "./state.js?v=1.11.0";

// ── Thread discovery ────────────────────────────────────────────────────────

/**
 * Groups `messages/<box>/<folder>/message_N.json` entries by folder. Message
 * requests and archived chats sit beside the inbox; their folder keeps the box
 * name ("message_requests/jane_123") so it can't collide with an inbox one.
 * @returns {Array<{ folder: string, files: Object[] }>}
 */
export function findThreads(entries) {
    const map = new Map();
    entries.forEach((entry) => {
        if (entry.directory) return;
        const m = entry.filename.match(/messages\/(inbox|message_requests|archived_threads|filtered_threads)\/([^/]+)\/message_\d+\.json$/i);
        if (!m) return;
        const box = m[1].toLowerCase();
        const folder = box === "inbox" ? m[2] : `${box}/${m[2]}`;
        if (!map.has(folder)) map.set(folder, { folder, files: [] });
        map.get(folder).files.push(entry);
    });
    return Array.from(map.values());
}

/** Returns parsed JSON for a thread part, or null for a malformed/empty part. */
export function parseMessageFile(text) {
    try {
        const data = JSON.parse(String(text || ""));
        return data && typeof data === "object" && !Array.isArray(data) ? data : null;
    } catch {
        return null;
    }
}

/** "jane_doe_1234567890" → "jane doe": drops Instagram's numeric suffix. */
export function folderLabel(folder) {
    const name = baseName(folder);
    return name.replace(/_[a-z0-9]{6,}$/i, "").replace(/_/g, " ").trim() || name;
}

/** Where a conversation lives when it isn't the inbox ("Request", "Archived", …). */
export function folderBoxLabel(folder) {
    return { message_requests: "Message request", archived_threads: "Archived", filtered_threads: "Filtered" }[folder.split("/")[0]] || "";
}

/** message_1.json, message_2.json, … in numeric order. */
export function sortMessageFiles(files) {
    const number = (entry) => parseInt(entry.filename.match(/message_(\d+)\.json$/i)?.[1] || "0", 10);
    return [...files].sort((a, b) => number(a) - number(b));
}

/** Returns valid messages in chronological order, with stable ties. */
export function sortMessagesChronologically(messages) {
    // A record without a time stays beside its neighbour in the file rather
    // than sinking to 1 January 1970.
    let neighbour = 0;
    return messages
        .filter((message) => message && typeof message === "object")
        .map((message, index) => {
            neighbour = Number(message.timestamp_ms) || neighbour;
            return { message, index, ts: neighbour };
        })
        .sort((a, b) => a.ts - b.ts || a.index - b.index)
        .map(({ message }) => message);
}

export { initialsFor };

// ── Media store ─────────────────────────────────────────────────────────────

/** Lookup key for a media URI or ZIP path. */
export function normalizeKey(path) {
    return String(path || "").trim().toLowerCase().replace(/\\/g, "/");
}

/** Registers every non-JSON entry in the ZIP as a media record. */
export function buildMediaStore(entries) {
    let index = 0;
    entries.forEach((entry) => {
        if (entry.directory || entry.filename.toLowerCase().endsWith(".json")) return;

        const name = baseName(entry.filename);
        // Instagram photos can be .webp; they must stay images, not stickers.
        const mediaType = detectMediaType(name, { stickers: false });
        // Never the file name: ids go into attributes and selectors unescaped.
        const id = `igm-${index++}`;
        const media = {
            id,
            name,
            path: entry.filename,
            kind: mediaType.kind,
            mime: mediaType.mime,
            entry,
            url: "",
            loadingPromise: null,
            hasLoaded: false
        };

        igState.mediaStore.set(id, media);
        [normalizeKey(entry.filename), normalizeKey(name)].forEach((key) => {
            if (key && !igState.mediaLookup.has(key)) igState.mediaLookup.set(key, media);
        });
    });
}

/**
 * Lets the message structure correct a classification made from the file name
 * alone. Instagram voice notes are .mp4 files listed under `audio_files`; the
 * store (built from ZIP names) calls them videos, so they rendered as a black
 * video player and never reached the Voice notes gallery.
 */
export function applyKindHint(media, hint) {
    if (!media || hint !== "audio" || media.kind === "audio") return media;
    const type = detectMediaType(media.name, { stickers: false, hint });
    if (type.kind === "audio") {
        media.kind = "audio";
        media.mime = type.mime;
    }
    return media;
}

/** Finds the record for a message's media URI, trying looser keys in turn. */
export function findMedia(uri) {
    if (!uri) return null;
    const candidates = [
        normalizeKey(uri),
        normalizeKey(baseName(uri)),
        normalizeKey(uri.replace(/^[^/]*\/[^/]*\/[^/]*\/[^/]*\//, "")) // strip 4 leading path segments
    ].filter(Boolean);

    for (const key of candidates) {
        const media = igState.mediaLookup.get(key);
        if (media) return media;
    }
    return null;
}

// ── Messages ────────────────────────────────────────────────────────────────

/**
 * What a shared Instagram link points at: "reel", "post", "story", "video"
 * (IGTV) or "" for anything else. The export has no thumbnail for a shared
 * reel or post, so the viewer draws a card from this, the owner and caption.
 */
export function shareKindOf(link) {
    let url;
    try {
        url = new URL(String(link || ""));
    } catch {
        return "";
    }
    if (!/^https?:$/.test(url.protocol) || !/(^|\.)instagram\.com$/i.test(url.hostname)) return "";
    const [first, second] = url.pathname.split("/").filter(Boolean).map((part) => part.toLowerCase());
    if ((first === "reel" || first === "reels") && second) return "reel";
    if (first === "p" && second) return "post";
    if (first === "tv" && second) return "video";
    if (first === "stories" && second) return "story";
    return "";
}

const ATTACHMENT_NOTE_RE = /^.{1,80} sent an attachment\.$/;
const REACTED_RE = /^Reacted (\S+) to (?:your|a) message\s*$/;
const CHAT_EVENT_RE = /^(?:.{1,80} )?(?:missed (?:a|your) (?:video chat|audio call|call|video call)|started (?:a|an) (?:video chat|audio call|call|video call)|(?:the )?(?:video chat|audio call|call|video call) ended)\b.{0,80}$/i;

/** "2:05" for a call's length in seconds. */
const callLength = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
const reactionKey = (emoji) => String(emoji || "").replace(/\uFE0F/g, "");

/** Who reacted with what anywhere in the thread, as "name\nemoji". */
function collectReactions(rawMessages) {
    const seen = new Set();
    rawMessages.forEach((raw) => (Array.isArray(raw?.reactions) ? raw.reactions : []).forEach((reaction) => {
        if (typeof reaction?.actor !== "string" || typeof reaction?.reaction !== "string") return;
        seen.add(`${fixMojibake(reaction.actor)}\n${reactionKey(fixMojibake(reaction.reaction))}`);
    }));
    return seen;
}

/**
 * Records that report something happening rather than something said: unsent
 * messages, calls, likes. Instagram writes these as ordinary messages; the
 * viewer shows them as centred lines. Returns null for a real message.
 */
export function describeEvent(raw, sender, content) {
    if (raw.is_unsent === true) return { kind: "unsent", text: `${sender} unsent a message` };

    const seconds = Number(raw.call_duration);
    if (raw.call_duration !== undefined && raw.call_duration !== null && Number.isFinite(seconds)) {
        const what = content.replace(/\.$/, "") || (seconds > 0 ? `Call from ${sender}` : `Missed call from ${sender}`);
        return { kind: "call", text: seconds > 0 ? `${what} · ${callLength(seconds)}` : what };
    }
    // A reaction on the line itself means people treated it as a message.
    if (Array.isArray(raw.reactions) && raw.reactions.length) return null;
    if (/^Liked a message$/.test(content)) return { kind: "like", text: `${sender} liked a message` };
    const reaction = content.match(REACTED_RE);
    if (reaction) return { kind: "reaction", reaction: reaction[1], text: `${sender} reacted ${reaction[1]} to a message` };
    if (ATTACHMENT_NOTE_RE.test(content)) return { kind: "attachment", text: content };
    if (CHAT_EVENT_RE.test(content)) return { kind: "call", text: content.replace(/\.$/, "") };
    return null;
}

/** "10:42 PM" in the browser's locale. */
export function formatTime(date) {
    return formatMessageTime(date.getTime(), igState.settings);
}

/**
 * Converts Instagram's raw message records (oldest first) into
 * `igState.messages`, inserting a day marker whenever the date changes, and
 * updates the analytics tallies.
 */
export function parseMessages(rawMessages) {
    if (!Array.isArray(rawMessages)) rawMessages = [];
    let lastDateStr = "";
    let lastTs = 0;
    let idx = 0;
    const reacted = collectReactions(rawMessages);

    // Long threads have many messages a day; formatting a date is slow.
    let labelDay = "";
    let label = "";
    const dayLabel = (ts, date) => {
        const day = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
        if (day !== labelDay) {
            labelDay = day;
            label = formatDateLabel(ts, igState.settings);
        }
        return label;
    };
    const pushDateMarker = (dateStr, ts) => {
        if (!ts || dateStr === lastDateStr) return;
        igState.messages.push({ type: "date", id: `igd-${idx}`, content: dateStr, ts });
        lastDateStr = dateStr;
    };

    rawMessages.forEach((raw) => {
        if (!raw || typeof raw !== "object") return;
        const parsedTimestamp = Number(raw.timestamp_ms);
        const ts = Number.isFinite(parsedTimestamp) && parsedTimestamp > 0 ? parsedTimestamp : lastTs;
        lastTs = ts;
        const date = new Date(ts);
        const dateStr = dayLabel(ts, date);

        const sender = fixMojibake(String(raw.sender_name || "Unknown"));
        const isMe = sender.toLowerCase() === igState.myName.toLowerCase();
        let content = typeof raw.content === "string" && raw.content ? fixMojibake(raw.content) : "";
        const shareLink = raw.share?.link || null;
        const shareText = raw.share?.share_text ? fixMojibake(raw.share.share_text) : null;
        const shareOwner = typeof raw.share?.original_content_owner === "string" && raw.share.original_content_owner.trim()
            ? fixMojibake(raw.share.original_content_owner.trim().replace(/^@/, ""))
            : null;
        // Emoji and names get the same latin1 repair as message text; only
        // strings count (a number or object in the field is not a reaction).
        const reactions = normalizeReactions((Array.isArray(raw.reactions) ? raw.reactions : []).map((r) => (r && typeof r === "object" ? {
            reaction: typeof r.reaction === "string" ? fixMojibake(r.reaction) : "",
            actor: typeof r.actor === "string" ? fixMojibake(r.actor) : "",
            timestamp: r.timestamp ?? r.timestamp_ms
        } : null)));

        const mediaItems = [];
        const addMediaItem = (uri, kindHint) => {
            const media = applyKindHint(findMedia(uri), kindHint);
            const name = baseName(uri || kindHint);
            if (media) {
                mediaItems.push({ id: media.id, status: "available", name: media.name, kind: media.kind, mime: media.mime });
            } else {
                mediaItems.push({ id: `igmiss-${idx}-${mediaItems.length}`, status: "missing", name, kind: kindHint });
            }
        };

        (Array.isArray(raw.photos) ? raw.photos : []).forEach((p) => addMediaItem(p?.uri, "image"));
        (Array.isArray(raw.videos) ? raw.videos : []).forEach((v) => addMediaItem(v?.uri, "video"));
        (Array.isArray(raw.audio_files) ? raw.audio_files : []).forEach((a) => addMediaItem(a?.uri, "audio"));
        (Array.isArray(raw.gifs) ? raw.gifs : []).forEach((g) => addMediaItem(g?.uri, "image"));
        if (raw.sticker?.uri) addMediaItem(raw.sticker.uri, "sticker");
        (Array.isArray(raw.files) ? raw.files : []).forEach((file) => {
            const uri = typeof file === "string" ? file : file?.uri || file?.file_name || "";
            if (uri) addMediaItem(uri, detectMediaType(baseName(uri), { stickers: false }).kind);
        });

        // "X sent an attachment." only says what the card below it shows.
        if ((shareLink || shareText || mediaItems.length) && ATTACHMENT_NOTE_RE.test(content.trim())) content = "";

        const event = shareLink || shareText || mediaItems.length ? null : describeEvent(raw, sender, content.trim());
        if (event) {
            const repeats = event.reaction && reacted.has(`${sender}\n${reactionKey(event.reaction)}`);
            if (!repeats) {
                pushDateMarker(dateStr, ts);
                igState.messages.push({ type: "system", id: `igs-${idx}`, ts, kind: event.kind, content: event.text });
            }
            idx++;
            return;
        }

        // Skip truly empty/unsupported messages (no text, media, share, or reactions)
        if (!content.trim() && !mediaItems.length && !shareLink && !shareText && !reactions.length) {
            idx++;
            return;
        }

        pushDateMarker(dateStr, ts);

        igState.senderStats[sender] = (igState.senderStats[sender] || 0) + 1;
        igState.hourlyStats[date.getHours()] += 1;
        if (content) countEmojis(content, igState.emojiStats);
        igState.messageOnlyCount++;
        igState.mediaCount += mediaItems.length;
        igState.mediaMissingCount += mediaItems.filter((item) => item.status === "missing").length;

        igState.messages.push({
            type: "msg",
            id: `igmsg-${idx}`,
            ts,
            time: formatTime(date),
            sender,
            isMe,
            text: content,
            mediaItems,
            reactions,
            shareLink,
            shareText,
            shareOwner
        });

        idx++;
    });

    igState.filteredMessages = igState.messages;
    igState.renderRange = tailRange(igState.filteredMessages.length, IG_MAX_RENDERED);
}
