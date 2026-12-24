/**
 * ============================================================================
 * What kind of message is this?
 * ============================================================================
 * WhatsApp writes deleted messages, edits, calls, polls and locations into
 * the export as ordinary text. These pure helpers recognise them so the
 * viewer can show them for what they are. The lists are closed and matched
 * against the whole message: a chat that merely mentions "voice call" is
 * still text. Tested in tests/whatsapp-messages.test.mjs.
 * ============================================================================
 */

const DELETED = new Set([
    "this message was deleted", "you deleted this message",
    "diese nachricht wurde gelöscht", "du hast diese nachricht gelöscht",
    "se eliminó este mensaje", "eliminaste este mensaje",
    "ce message a été supprimé", "vous avez supprimé ce message",
    "mensagem apagada", "esta mensagem foi apagada", "você apagou esta mensagem",
    "questo messaggio è stato eliminato", "hai eliminato questo messaggio"
]);

const EDITED_RE = /\s*<(?:this message was edited|diese nachricht wurde bearbeitet|se editó este mensaje|ce message a été modifié|mensagem editada|questo messaggio è stato modificato)\.?>\s*$/i;

const CALL_RE = /^(missed )?(group )?(voice|video) call(?:,\s*(.+))?$/i;
const LOCATION_RE = /^(live location shared|location)?:?\s*(https:\/\/(?:maps\.google\.com|www\.google\.com\/maps)\/\S*?q=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)\S*)$/i;
const POLL_RE = /^poll:\s*\n?/i;
const OPTION_RE = /^option:\s*(.*?)\s*\((\d+)\s*votes?\)\s*$/i;

/** Splits off WhatsApp's "<This message was edited>" suffix. */
export function splitEdited(text) {
    const value = String(text || "");
    const match = value.match(EDITED_RE);
    return match ? { text: value.slice(0, match.index), edited: true } : { text: value, edited: false };
}

export function isDeletedText(text) {
    return DELETED.has(String(text || "").trim().replace(/\.$/, "").toLowerCase());
}

/** "Missed voice call, Tap to call back" → { video, missed, label, detail }. */
export function parseCall(text) {
    const match = String(text || "").trim().match(CALL_RE);
    if (!match) return null;
    const [, missed, group, medium, detail = ""] = match;
    const words = [missed && "Missed", group && "group", medium.toLowerCase(), "call"].filter(Boolean).join(" ");
    return {
        video: medium.toLowerCase() === "video",
        missed: Boolean(missed) || /^no answer$/i.test(detail),
        label: words[0].toUpperCase() + words.slice(1),
        // "Tap to call back" is a button in WhatsApp, not something that happened.
        detail: /^tap to call back$/i.test(detail) ? "" : detail
    };
}

/** A shared pin: { url, latitude, longitude, live }. */
export function parseLocation(text) {
    const match = String(text || "").trim().match(LOCATION_RE);
    if (!match) return null;
    return { url: match[2], latitude: match[3], longitude: match[4], live: /^live/i.test(match[1] || "") };
}

/** "POLL:" blocks → { question, options: [{ text, votes }], votes }. */
export function parsePoll(text) {
    const value = String(text || "").trim();
    if (!POLL_RE.test(value)) return null;
    const lines = value.replace(POLL_RE, "").split("\n").map((line) => line.trim()).filter(Boolean);
    const options = [];
    const question = [];
    for (const line of lines) {
        const match = line.match(OPTION_RE);
        if (match) options.push({ text: match[1], votes: Number(match[2]) });
        else if (!options.length) question.push(line);
        else return null; // something after the options: not a poll we understand
    }
    if (!options.length) return null;
    return { question: question.join(" "), options, votes: options.reduce((sum, option) => sum + option.votes, 0) };
}

/**
 * Content that starts with WhatsApp's invisible marker (U+200E) but was still
 * sent by a person: attachments, calls, deleted messages and so on. Everything
 * else behind the marker is WhatsApp talking.
 */
export function isMarkedUserContent(text) {
    const value = String(text || "").trim();
    return /\bomitted$/i.test(value) || /<attached:/i.test(value) || /^(contact|poll|live location|location|waiting for this message|you received a view once|view once)\b/i.test(value)
        || isDeletedText(value) || Boolean(parseCall(value)) || Boolean(parseLocation(value));
}

/** The notice WhatsApp puts at the top of every chat, whoever it is filed under. */
export function isEncryptionNotice(text) {
    return /^messages (and calls|to this (chat|group)( and calls)?) are( now)?( secured with)? end-to-end encrypt/i.test(String(text || "").trim());
}
