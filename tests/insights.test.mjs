/** The figures behind the Analytics drawer, and the sample chat they are shown off with. */
import test from "node:test";
import assert from "node:assert/strict";
import { versioned } from "./versioned.mjs";

const {
    buildInsights, dayKey, describeDuration, longestStreak, median, onThisDay, shadeBounds, shadeOf, yearsOf
} = await versioned("../js/shared/insights.js");

const at = (day, hour = 12, minute = 0, month = 0, year = 2024) => new Date(year, month, day, hour, minute).getTime();
const say = (sender, time, text = "hi", media = 0) => ({ sender, time, text, media, id: `${sender}-${time}` });

test("people: messages, words and media, most talkative first", () => {
    const { people, words } = buildInsights([say("Ann", at(1), "one"), say("Bob", at(1, 12, 1), "two  words"), say("Bob", at(1, 12, 2), "", 2)]);
    assert.deepEqual(people.map(({ name, messages, words: count, media }) => [name, messages, count, media]), [["Bob", 2, 2, 2], ["Ann", 1, 1, 0]]);
    assert.equal(people[0].wordsPerMessage, 1);
    assert.equal(words, 3);
});

test("a conversation starts after six silent hours, and that gap is not a reply", () => {
    const { people } = buildInsights([
        say("Ann", at(1, 9)), say("Bob", at(1, 9, 10)), say("Bob", at(1, 9, 11)), say("Ann", at(1, 9, 31)),
        say("Bob", at(1, 20)), say("Ann", at(1, 20, 2))
    ]);
    const of = (name) => people.find((person) => person.name === name);
    assert.equal(of("Ann").starts, 1);
    assert.equal(of("Bob").starts, 1);
    assert.equal(of("Bob").replyMs, 10 * 60000);
    assert.equal(of("Ann").replyMs, 11 * 60000, "median of 20 and 2 minutes");
});

test("a message without a readable date counts for its sender only", () => {
    const insights = buildInsights([say("Ann", null), say("Ann", at(3))]);
    assert.equal(insights.people[0].messages, 2);
    assert.equal(insights.activeDays, 1);
    assert.equal(insights.hours.reduce((a, b) => a + b), 1);
});

test("nothing to count is not an error", () => {
    const insights = buildInsights([]);
    assert.deepEqual(insights.people, []);
    assert.equal(insights.busiestDay, "");
    assert.equal(insights.streak.length, 0);
});

test("streaks cross months, leap days and clock changes", () => {
    assert.deepEqual(longestStreak(["2024-02-27", "2024-02-28", "2024-02-29", "2024-03-01", "2024-03-05"]), { length: 4, from: "2024-02-27", to: "2024-03-01" });
    assert.equal(longestStreak(["2024-03-30", "2024-03-31", "2024-04-01"]).length, 3);
    assert.equal(longestStreak(["2024-10-26", "2024-10-27", "2024-10-28"]).length, 3);
    assert.equal(longestStreak([]).length, 0);
});

test("busiest day and years", () => {
    const { busiestDay, days } = buildInsights([say("A", at(1)), say("A", at(2)), say("A", at(2, 13)), say("A", at(2, 1, 0, 5, 2022))]);
    assert.equal(busiestDay, "2024-01-02");
    assert.deepEqual(yearsOf(days), [2024, 2022]);
    assert.equal(days.get("2024-01-02").firstId, `A-${at(2)}`);
});

test("calendar shades: a frantic day doesn't flatten the others", () => {
    const bounds = shadeBounds([1, 2, 3, 900]);
    assert.deepEqual([0, 1, 2, 3, 900].map((count) => shadeOf(count, bounds)), [0, 1, 2, 3, 4]);
    assert.equal(shadeOf(5, shadeBounds([5, 5, 5])), 1);
    assert.deepEqual(shadeBounds([]), [0, 0, 0]);
});

test("on this day looks at earlier years only", () => {
    const { days } = buildInsights([say("A", at(10, 9, 0, 1, 2023)), say("A", at(10, 9, 0, 1, 2024)), say("A", at(10, 9, 0, 1, 2025)), say("A", at(11, 9, 0, 1, 2024))]);
    assert.deepEqual(onThisDay(days, new Date(2025, 1, 10)).map((day) => day.key), ["2024-02-10", "2023-02-10"]);
});

test("durations read naturally", () => {
    assert.deepEqual([null, 20000, 240000, 3600000, 7500000].map(describeDuration), ["", "under a minute", "4 min", "1 h", "2 h 5 min"]);
    assert.equal(median([3, 1, 2]), 2);
    assert.equal(dayKey(new Date(2026, 0, 5)), "2026-01-05");
});

test("the sample chat reads as a real export and shows off every message type", async () => {
    const { buildSampleText } = await versioned("../js/whatsapp/sample.js");
    const { parseHeaderLine } = await versioned("../js/whatsapp-parser.js");
    const kinds = await versioned("../js/whatsapp/message-kind.js");
    const today = new Date(2027, 1, 10);
    const { text, files } = buildSampleText(today);
    assert.equal(buildSampleText(today).text, text, "the same every time");

    const headers = text.trim().split("\n").map((line) => parseHeaderLine(line)).filter(Boolean);
    assert.ok(headers.length > 120);
    assert.deepEqual([...new Set(headers.map((header) => header.sender).filter(Boolean))].sort(), ["Dikshita", "Paras"]);
    assert.match(text, /This message was deleted/);
    assert.match(text, /<This message was edited>/);
    assert.ok(headers.some((header) => header.content && kinds.parseCall(header.content)));
    Object.values(files).forEach((name) => assert.ok(text.includes(`${name} (file attached)`), name));

    // Nothing is dated in the future, however late the day's last message is.
    const dates = [...text.matchAll(/^(\d\d)\/(\d\d)\/(\d{4}),/gm)].map(([, d, m, y]) => new Date(y, m - 1, d));
    assert.ok(dates.every((date) => date < today));
    assert.ok(dates.every((date, index) => !index || date >= dates[index - 1]), "in order");
});
