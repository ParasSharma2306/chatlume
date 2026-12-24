/**
 * ============================================================================
 * Chat insights
 * ============================================================================
 * Turns a chat into the numbers behind the Analytics drawer: per person, per
 * hour, per weekday and per day. Pure functions over plain events, so both
 * viewers (and the tests) share one definition of every figure.
 *
 * An event is { sender, time, id, text, media }: `time` in epoch ms (local
 * wall clock), or null when the export's date couldn't be read, in which case
 * the message still counts for its sender but not for any calendar figure.
 * ============================================================================
 */

/** A silence longer than this ends a conversation; the next message starts one. */
export const CONVERSATION_GAP_MS = 6 * 60 * 60 * 1000;

const pad = (value) => String(value).padStart(2, "0");

/** "2022-12-14" for a local date. */
export function dayKey(date) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The local date a day key stands for. */
export function dateOfKey(key) {
    const [year, month, day] = key.split("-").map(Number);
    return new Date(year, month - 1, day);
}

export function countWords(text) {
    const trimmed = String(text || "").trim();
    return trimmed ? trimmed.split(/\s+/).length : 0;
}

export function median(values) {
    if (!values.length) return null;
    const sorted = [...values].sort((a, b) => a - b);
    const middle = sorted.length >> 1;
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** Longest run of consecutive days in sorted day keys. */
export function longestStreak(keys) {
    let best = { length: 0, from: "", to: "" };
    let start = 0;
    keys.forEach((key, index) => {
        if (index) {
            const next = dateOfKey(keys[index - 1]);
            next.setDate(next.getDate() + 1);
            if (dayKey(next) !== key) start = index;
        }
        if (index - start + 1 > best.length) best = { length: index - start + 1, from: keys[start], to: key };
    });
    return best;
}

/** @param {Iterable} events  In chat order. */
export function buildInsights(events) {
    const people = new Map();
    const hours = Array(24).fill(0);
    const weekdays = Array(7).fill(0); // 0 = Sunday, as Date.getDay()
    const days = new Map();
    let words = 0;
    let previous = null;

    for (const event of events) {
        let person = people.get(event.sender);
        if (!person) {
            person = { name: event.sender, messages: 0, words: 0, media: 0, starts: 0, replies: [] };
            people.set(event.sender, person);
        }
        const count = countWords(event.text);
        person.messages += 1;
        person.words += count;
        person.media += event.media || 0;
        words += count;

        if (!Number.isFinite(event.time)) continue;
        const date = new Date(event.time);
        hours[date.getHours()] += 1;
        weekdays[date.getDay()] += 1;
        const key = dayKey(date);
        const day = days.get(key);
        if (day) day.count += 1;
        else days.set(key, { count: 1, firstId: event.id });

        const gap = previous ? event.time - previous.time : Infinity;
        if (gap > CONVERSATION_GAP_MS) person.starts += 1;
        else if (previous.sender !== event.sender && gap >= 0) person.replies.push(gap);
        previous = event;
    }

    const keys = [...days.keys()].sort();
    const busiestDay = keys.reduce((best, key) => (days.get(key).count > (days.get(best)?.count || 0) ? key : best), "");
    return {
        people: [...people.values()]
            .map(({ replies, ...person }) => ({
                ...person,
                wordsPerMessage: person.messages ? person.words / person.messages : 0,
                replyMs: median(replies)
            }))
            .sort((a, b) => b.messages - a.messages),
        words, hours, weekdays, days,
        firstDay: keys[0] || "",
        lastDay: keys[keys.length - 1] || "",
        activeDays: keys.length,
        busiestDay,
        streak: longestStreak(keys)
    };
}

/** The years a chat covers, newest first. */
export function yearsOf(days) {
    return [...new Set([...days.keys()].map((key) => Number(key.slice(0, 4))))].sort((a, b) => b - a);
}

/**
 * Upper bounds of the first three of four shades, by quartile of the active
 * days. One frantic day would otherwise leave every other day looking empty.
 */
export function shadeBounds(counts) {
    const sorted = counts.filter((count) => count > 0).sort((a, b) => a - b);
    if (!sorted.length) return [0, 0, 0];
    return [0.25, 0.5, 0.75].map((share) => sorted[Math.min(sorted.length - 1, Math.ceil(share * sorted.length) - 1)]);
}

/** 0 for a silent day, else 1 (few messages) to 4 (many). */
export function shadeOf(count, bounds) {
    if (!count) return 0;
    const index = bounds.findIndex((bound) => count <= bound);
    return index === -1 ? 4 : index + 1;
}

/** The same calendar day in earlier years, newest first. */
export function onThisDay(days, today = new Date()) {
    const suffix = `-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
    return [...days.entries()]
        .filter(([key]) => key.endsWith(suffix) && Number(key.slice(0, 4)) < today.getFullYear())
        .map(([key, day]) => ({ key, ...day }))
        .sort((a, b) => (a.key < b.key ? 1 : -1));
}

/** "4 min", "2 h 5 min", "under a minute". */
export function describeDuration(ms) {
    if (ms === null || !Number.isFinite(ms)) return "";
    const minutes = Math.round(ms / 60000);
    if (minutes < 1) return "under a minute";
    if (minutes < 60) return `${minutes} min`;
    return minutes % 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes / 60} h`;
}
