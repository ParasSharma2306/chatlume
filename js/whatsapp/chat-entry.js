/**
 * ============================================================================
 * Finding the chat inside an exported ZIP
 * ============================================================================
 * A shared .txt attachment can be larger than the chat itself, so size alone
 * picks the wrong file. WhatsApp's own names win; otherwise the first .txt
 * that actually starts like a chat; only then the largest.
 * ============================================================================
 */
import { parseHeaderLine } from "../whatsapp-parser.js?v=1.11.0";
import { baseName } from "../shared/media-types.js?v=1.11.0";

const HEAD_BYTES = 8192;
const MAX_PROBES = 8;

/** "_chat.txt" (iOS) or "WhatsApp Chat with …" (Android), by file name alone. */
export function chatFileByName(entries) {
    const named = (pattern) => entries.find((entry) => pattern.test(baseName(entry.filename)));
    return named(/^_chat\.txt$/i) || named(/^WhatsApp Chat (with|-) .*\.txt$/i) || null;
}

/** Whether a text begins like an export: a timestamped line near the top. */
export function looksLikeChat(text) {
    return String(text || "").split("\n").slice(0, 40).some((line) => parseHeaderLine(line));
}

/** The first few KB of an entry, without decompressing the rest. */
async function readHead(entry) {
    const chunks = [];
    let size = 0;
    try {
        await entry.getData(new WritableStream({
            write(chunk) {
                chunks.push(chunk);
                size += chunk.length;
                if (size >= HEAD_BYTES) throw new Error("enough");
            }
        }));
    } catch (error) {
        if (!size) return "";
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    chunks.forEach((chunk) => {
        bytes.set(chunk, offset);
        offset += chunk.length;
    });
    return new TextDecoder("utf-8").decode(bytes.subarray(0, HEAD_BYTES));
}

export async function findChatEntry(entries) {
    const texts = entries
        .filter((entry) => entry.filename.toLowerCase().endsWith(".txt"))
        .sort((a, b) => b.uncompressedSize - a.uncompressedSize);
    if (texts.length < 2) return texts[0];

    const named = chatFileByName(texts);
    if (named) return named;
    for (const entry of texts.slice(0, MAX_PROBES)) {
        if (looksLikeChat(await readHead(entry))) return entry;
    }
    return texts[0];
}
