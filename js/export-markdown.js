/**
 * Markdown export: the open chat as a plain-text .md file for notes apps and
 * archives. Takes the same normalised messages as the HTML export (export.js),
 * so Anonymize and the sender filter apply here too. Attachments are listed by
 * file name; the .zip export is the one that carries the files.
 */
import { downloadBlob, exportBaseName } from "./export.js?v=1.11.0";

/** Keeps message text literal: "*" stays an asterisk, "#" never makes a heading. */
export function escapeMarkdown(text) {
  return String(text || "")
    .replace(/[\\`*_[\]<>|~]/g, "\\$&")
    .replace(/^(\s*)(#{1,6}\s|[-+]\s|\d+[.)]\s|>)/gm, (_, space, mark) => `${space}\\${mark}`);
}

/** Escapes everything but links, which readers expect to be able to follow. */
function markdownText(text) {
  return String(text || "")
    .split(/(https?:\/\/[^\s<>]+)/)
    .map((part, index) => (index % 2 ? `<${part}>` : escapeMarkdown(part)))
    .join("")
    // Two spaces before the break keep lines apart; the indent keeps them in the message.
    .replace(/\n/g, "  \n");
}

export function buildMarkdown({ title = "Chat", messageCount = 0, messages = [], exportedAt = new Date() } = {}) {
  const lines = [`# ${escapeMarkdown(title)}`, "", `${messageCount.toLocaleString()} messages. Exported with ChatLume on ${exportedAt.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })}.`];
  messages.forEach((item) => {
    if (!item) return;
    if (item.type === "date") {
      lines.push("", `## ${escapeMarkdown(item.label)}`);
      return;
    }
    if (item.type === "system") {
      lines.push("", `*${escapeMarkdown(item.text).replace(/\n/g, " ")}*`);
      return;
    }
    const parts = [
      item.text && (item.note ? `*${escapeMarkdown(item.text)}*` : markdownText(item.text)),
      ...(item.media || []).map((media) => `[Attachment: ${escapeMarkdown(media.name || "file")}]`),
      (item.shareText || item.shareLink) && [item.shareText && markdownText(item.shareText), item.shareLink && markdownText(item.shareLink)].filter(Boolean).join(" ")
    ].filter(Boolean);
    const when = [item.time, item.edited && "edited"].filter(Boolean).join(", ");
    lines.push("", `**${escapeMarkdown(item.sender)}**${when ? ` (${escapeMarkdown(when)})` : ""}: ${parts.join("  \n")}`);
    if (item.reactions?.length) {
      lines.push(`  \n${item.reactions.map((reaction) => `${reaction.reaction}${reaction.actor ? ` ${escapeMarkdown(reaction.actor)}` : ""}`).join(", ")}`);
    }
  });
  return `${lines.join("\n")}\n`;
}

export function exportChatAsMarkdown(options) {
  const markdown = buildMarkdown(options);
  downloadBlob(new Blob([markdown], { type: "text/markdown;charset=utf-8" }), `${exportBaseName(options.title)}.md`);
}
