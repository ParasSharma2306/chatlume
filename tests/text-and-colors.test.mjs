/** Search folding, initials, sender colours, voice-note drawing, Markdown and date tie-breaks. */
import test from "node:test";
import assert from "node:assert/strict";
import { versioned } from "./versioned.mjs";

const { foldText, highlightOutsideTags, initialsFor, searchableText } = await versioned("../js/shared/text.js");

test("search ignores case, accents and Arabic vowel marks", () => {
    assert.equal(foldText("Café ZOË"), "cafe zoe");
    assert.equal(foldText("مَرْحَبًا"), foldText("مرحبا"));
    assert.equal(foldText("한국어"), "한국어", "Hangul stays composed");
    const text = searchableText(["Maya", "*really* good café", "notes.pdf"]);
    ["maya", "really good cafe", "*really*", "notes.pdf"].forEach((query) => assert.ok(text.includes(foldText(query)), query));
    assert.ok(!text.includes("maya really"), "a match never spans two fields");
});

test("what search finds, the highlight marks", () => {
    assert.equal(highlightOutsideTags("un café noir", "CAFE"), 'un <span class="hl">café</span> noir');
    assert.equal(highlightOutsideTags('<a href="http://a.b">a &amp; b</a>', "a"), '<a href="http://a.b"><span class="hl">a</span> &amp; b</a>');
    assert.equal(highlightOutsideTags("a &amp; b", "amp"), "a &amp; b");
    assert.equal(highlightOutsideTags("a &amp; b", "&"), 'a <span class="hl">&amp;</span> b');
});

test("initials are letters", () => {
    const cases = { "Lake Weekend (sample)": "LW", "Ann Lee": "AL", Maya: "MA", "(work)": "WO", "🎉 Party": "PA", "🎉🎂": "🎉", "": "?", "+44 7700 900123": "49", "Zoë Ångström": "ZÅ" };
    for (const [name, initials] of Object.entries(cases)) assert.equal(initialsFor(name), initials, name);
});

function contrast(a, b) {
    const luminance = (hex) => {
        const [r, g, bl] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
    };
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
}

test("every sender colour is readable on the bubble it sits on", async () => {
    const { SENDER_COLORS, SENDER_COLORS_LIGHT } = await versioned("../js/shared/colors.js");
    assert.equal(SENDER_COLORS.length, SENDER_COLORS_LIGHT.length);
    SENDER_COLORS.forEach((color) => assert.ok(contrast(color, "#202c33") >= 4.5, `${color} on dark: ${contrast(color, "#202c33").toFixed(2)}`));
    SENDER_COLORS_LIGHT.forEach((color) => assert.ok(contrast(color, "#ffffff") >= 4.5, `${color} on white: ${contrast(color, "#ffffff").toFixed(2)}`));
});

test("voice notes: clock and waveform", async () => {
    const { BARS, clock, peaksOf } = await versioned("../js/shared/voice-note.js");
    assert.deepEqual([0, 5, 65, 3605].map(clock), ["0:00", "0:05", "1:05", "1:00:05"]);
    assert.equal(peaksOf(new Float32Array(8000)).length, BARS);
    const rising = peaksOf(Float32Array.from({ length: 4800 }, (_, i) => (i / 4800) * (i % 2 ? 1 : -1)));
    assert.ok(rising[BARS - 1] > rising[0]);
    assert.ok(rising.every((peak) => peak >= 0 && peak <= 1));
    assert.equal(peaksOf(new Float32Array(10)).length, BARS, "shorter than the bars");
});

test("Markdown export keeps text literal and links live", async () => {
    const { buildMarkdown } = await versioned("../js/export-markdown.js");
    const markdown = buildMarkdown({
        title: "Trip *2024*", messageCount: 3, exportedAt: new Date(2027, 1, 10), messages: [
            { type: "date", label: "1 January 2024" },
            { type: "system", text: "Ann created group \"Trip\"" },
            { type: "msg", sender: "Ann_Lee", time: "09:15", text: "# not a heading\n- not a list\nsee https://a.b/c_d_e *wow*", media: [{ kind: "image", name: "IMG_1.jpg" }], edited: true },
            { type: "msg", sender: "Bob", time: "09:16", text: "This message was deleted", note: true, media: [] },
            { type: "msg", sender: "Zoë", time: "", text: "<script>x</script>", media: [], reactions: [{ reaction: "❤️", actor: "Bob" }] }
        ]
    });
    assert.match(markdown, /^# Trip \\\*2024\\\*\n/);
    assert.match(markdown, /\n## 1 January 2024\n/);
    assert.match(markdown, /\*\*Ann\\_Lee\*\* \(09:15, edited\): \\# not a heading/);
    assert.match(markdown, /<https:\/\/a\.b\/c_d_e> \\\*wow\\\*/);
    assert.match(markdown, /\[Attachment: IMG\\_1\.jpg\]/);
    assert.match(markdown, /\*\*Bob\*\* \(09:16\): \*This message was deleted\*/);
    assert.match(markdown, /\\<script\\>x\\<\/script\\>/);
    assert.match(markdown, /❤️ Bob/);
});

test("ambiguous dates are month first only for American 12-hour exports", async () => {
    const { tieBreakDateOrder } = await versioned("../js/whatsapp/format.js");
    assert.equal(tieBreakDateOrder("en-US", "9:15 AM"), "MDY");
    assert.equal(tieBreakDateOrder("en-US", "9:15\u202fPM"), "MDY");
    assert.equal(tieBreakDateOrder("en-US", "21:15"), "DMY");
    assert.equal(tieBreakDateOrder("en-IN", "9:15 am"), "DMY");
    assert.equal(tieBreakDateOrder("en-US", undefined), "DMY");
});

test("a search result shows the words around its match", async () => {
    const { snippetAround } = await versioned("../js/shared/search-results.js");
    assert.equal(snippetAround("meet at Café Zoë", "cafe"), "meet at Café Zoë");
    const long = `${"word ".repeat(40)}the Café is here ${"tail ".repeat(60)}`;
    const snippet = snippetAround(long, "CAFE");
    assert.match(snippet, /^…word .*the Café is here tail.*…$/);
    assert.ok(snippet.length <= 132);
    assert.equal(snippetAround("two\nlines", "missing"), "two lines");
    assert.ok(snippetAround("x".repeat(500), "x").endsWith("…"));
});
