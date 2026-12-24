/** Pure search helpers for the Instagram viewer: what a message matches on, and result stepping. */
import { foldText, searchableText } from "../shared/text.js?v=1.11.0";

const AS_IS = { name: (value) => value, text: (value) => value, fileName: (value) => value };

/**
 * Searchable words from one normalized Instagram message, as displayed:
 * pass the anonymize view so a hidden name can't be found by searching it.
 */
export function searchableMessageText(message, display = AS_IS) {
    return searchableText([
        display.name(message.sender || ""),
        display.text(message.text || ""),
        ...(message.mediaItems || []).map((media) => display.fileName(media.name || "")),
        display.text(message.shareText || ""),
        display.text(message.shareLink || ""),
        ...(message.reactions || []).map((reaction) => `${reaction.reaction || ""} ${display.name(reaction.actor || "")}`)
    ]);
}

export function findMessageSearchResults(messages, query, display = AS_IS) {
    const normalized = foldText(String(query || "").trim());
    if (!normalized) return [];
    return messages
        .filter((message) => message.type === "msg" && searchableMessageText(message, display).includes(normalized))
        .map((message) => message.id);
}

export function nextSearchIndex(index, resultCount, direction) {
    if (!resultCount) return -1;
    const step = direction === "up" ? -1 : 1;
    return (index + step + resultCount) % resultCount;
}
