import assert from "node:assert/strict";
import { beforeEach, describe, test } from "node:test";
import { versioned } from "./versioned.mjs";

// Viewer modules look elements up by id; in Node there are none.
globalThis.document ??= {
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() {},
    createElement: () => ({ style: {}, click() {} }),
    body: { classList: { toggle() {}, contains: () => false }, appendChild() {}, removeChild() {} }
};
globalThis.window ??= globalThis;
globalThis.requestAnimationFrame ??= (callback) => setTimeout(callback, 0);

const { parseHeaderLine } = await versioned("../js/whatsapp-parser.js");
const { parseChatData, omittedMediaLabel } = await versioned("../js/whatsapp/parser.js");
const { resetChatState } = await versioned("../js/whatsapp/session.js");
const { state } = await versioned("../js/whatsapp/state.js");
const { chatFileByName, findChatEntry, looksLikeChat } = await versioned("../js/whatsapp/chat-entry.js");
const { isDeletedText, isMarkedUserContent, parseCall, parseLocation, parsePoll, splitEdited } = await versioned("../js/whatsapp/message-kind.js");

const MARK = "\u200E";

async function parse(lines) {
    resetChatState();
    await parseChatData(Array.isArray(lines) ? lines.join("\n") : lines);
    return state.messages;
}
const messages = () => state.messages.filter((item) => item.type === "msg");
const systemLines = () => state.messages.filter((item) => item.type === "system").map((item) => item.content);

describe("message kinds", () => {
    test("edited suffix is split off, and only as a suffix", () => {
        assert.deepEqual(splitEdited("Fixed <This message was edited>"), { text: "Fixed", edited: true });
        assert.deepEqual(splitEdited("why does it say <This message was edited> there"), { text: "why does it say <This message was edited> there", edited: false });
    });

    test("deleted notices match whole messages only", () => {
        assert.equal(isDeletedText("This message was deleted"), true);
        assert.equal(isDeletedText("You deleted this message."), true);
        assert.equal(isDeletedText("This message was deleted by mistake"), false);
    });

    test("calls: missed, answered with a length, group and video", () => {
        assert.deepEqual(parseCall("Missed voice call"), { video: false, missed: true, label: "Missed voice call", detail: "" });
        assert.deepEqual(parseCall("Missed voice call, Tap to call back"), { video: false, missed: true, label: "Missed voice call", detail: "" });
        assert.deepEqual(parseCall("Video call, 12 min"), { video: true, missed: false, label: "Video call", detail: "12 min" });
        assert.equal(parseCall("Voice call, No answer").missed, true);
        assert.equal(parseCall("the voice call was great"), null);
        assert.equal(parseCall("null"), null);
    });

    test("polls keep the question, options and votes", () => {
        assert.deepEqual(parsePoll("POLL:\nWhich day?\nOPTION: Saturday (1 vote)\nOPTION: Sunday (0 votes)"), {
            question: "Which day?",
            options: [{ text: "Saturday", votes: 1 }, { text: "Sunday", votes: 0 }],
            votes: 1
        });
        assert.equal(parsePoll("POLL: anyone?"), null);
    });

    test("locations only accept Google Maps pins", () => {
        assert.deepEqual(parseLocation("location: https://maps.google.com/?q=48.85,2.29"), { url: "https://maps.google.com/?q=48.85,2.29", latitude: "48.85", longitude: "2.29", live: false });
        assert.equal(parseLocation("location: https://maps.google.com.evil.test/?q=1,2"), null);
        assert.equal(parseLocation("meet at https://maps.google.com/?q=1,2"), null);
    });

    test("omitted attachments are named, sentences are not", () => {
        assert.equal(omittedMediaLabel("<Media omitted>"), "Media omitted");
        assert.equal(omittedMediaLabel("image omitted"), "Photo");
        assert.equal(omittedMediaLabel("Report.pdf • 3 pages document omitted"), "Report.pdf");
        assert.equal(omittedMediaLabel("that image omitted"), "");
    });

    test("marked content from people is told apart from WhatsApp's notices", () => {
        assert.equal(isMarkedUserContent("image omitted"), true);
        assert.equal(isMarkedUserContent("Missed voice call, Tap to call back"), true);
        assert.equal(isMarkedUserContent("Alice added Bob"), false);
    });
});

describe("WhatsApp parsing fixes", () => {
    beforeEach(resetChatState);

    test("French Android timestamps", () => {
        const header = parseHeaderLine("14/12/2022 à 21:05 - Alice Example: salut");
        assert.equal(header.kind, "message");
        assert.equal(header.sender, "Alice Example");
        assert.equal(header.content, "salut");
    });

    test("a colon inside a quoted group name isn't a sender", () => {
        const header = parseHeaderLine('12/14/22, 9:05 PM - You created group "Trip: Planning"');
        assert.equal(header.kind, "system");
        assert.equal(header.content, 'You created group "Trip: Planning"');
    });

    test("iOS group events don't invent a participant", async () => {
        await parse([
            `[14/12/2022, 21:05:09] Trip Group: ${MARK}Messages and calls are end-to-end encrypted. No one outside of this chat, not even WhatsApp, can read or listen to them.`,
            `[14/12/2022, 21:05:10] Trip Group: ${MARK}Alice Example added Bob Sample 🎉`,
            "[14/12/2022, 21:06:00] Alice Example: Hi there",
            `[14/12/2022, 21:07:00] Bob Sample: ${MARK}image omitted`
        ]);
        assert.deepEqual(Object.keys(state.senderStats).sort(), ["Alice Example", "Bob Sample"]);
        assert.equal(state.messageOnlyCount, 2);
        assert.equal(systemLines().length, 2);
        assert.deepEqual(state.emojiStats, {}, "a demoted line leaves the emoji tally");
        assert.equal(state.hourlyStats.reduce((sum, count) => sum + count, 0), 2);
    });

    test("a one-to-one chat keeps the person whose name the notice is filed under", async () => {
        await parse([
            `[14/12/2022, 21:05:09] Alice Example: ${MARK}Messages and calls are end-to-end encrypted.`,
            "[14/12/2022, 21:06:00] Alice Example: Hi there"
        ]);
        assert.deepEqual({ ...state.senderStats }, { "Alice Example": 1 });
        assert.equal(messages()[0].text, "Hi there");
    });

    test("edited and deleted messages are flagged and cleaned", async () => {
        await parse([
            "12/14/22, 9:08 PM - Alice: Fixed the typo <This message was edited>",
            "12/14/22, 9:09 PM - Bob: This message was deleted"
        ]);
        assert.equal(messages()[0].text, "Fixed the typo");
        assert.equal(messages()[0].edited, true);
        assert.equal(messages()[1].deleted, true);
    });

    test("the file's final newline isn't part of the last message", async () => {
        await parse("12/14/22, 9:08 PM - Alice: one\n\ntwo\n");
        assert.equal(messages()[0].text, "one\n\ntwo");
    });
});

describe("finding the chat in a ZIP", () => {
    const entry = (filename, text, size = text.length) => ({
        filename,
        uncompressedSize: size,
        async getData(stream) {
            const writer = stream.getWriter();
            await writer.write(new TextEncoder().encode(text));
            await writer.close();
        }
    });
    const CHAT = "12/14/22, 9:08 PM - Alice: hi\n";

    test("WhatsApp's own file names win over size", () => {
        const decoy = entry("shopping-list.txt", "milk", 9e6);
        assert.equal(chatFileByName([decoy, entry("WhatsApp Chat with Jane.txt", CHAT)]).filename, "WhatsApp Chat with Jane.txt");
        assert.equal(chatFileByName([decoy, entry("export/_chat.txt", CHAT)]).filename, "export/_chat.txt");
        assert.equal(chatFileByName([decoy]), null);
    });

    test("renamed chats are recognised by content, then size", async () => {
        const chat = entry("jane.txt", CHAT);
        const decoy = entry("notes.txt", "milk\neggs\n", 9e6);
        assert.equal(await findChatEntry([decoy, chat]), chat);
        const other = entry("a.txt", "nothing", 5);
        assert.equal(await findChatEntry([other, decoy]), decoy);
        assert.equal(await findChatEntry([]), undefined);
        assert.equal(looksLikeChat("milk\n" + CHAT), true);
    });
});
