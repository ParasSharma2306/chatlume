/**
 * ============================================================================
 * The second year of ChatLume
 * ============================================================================
 * From 11 February 2027 to 9 February 2028, by the visitor's own date. site.js
 * imports this file between those days and at no other time.
 *
 * One sentence on the page ends in a small light instead of a full stop, a
 * different sentence each day. Nothing points it out. Following it opens the
 * night sky from the anniversary with 365 unlit lights in it, and one more of
 * them lit for every day so far, slowly drawing a "2". The ones this browser
 * came and found are green, and that list never leaves it.
 *
 * The anniversary itself was the first light. The last is lit on 9 February
 * 2028, and the day after that the full stops are only full stops again.
 * ============================================================================
 */
import { LIGHTS, SEEN_KEY, clamp, drawNumber, easeInOut, easeOut, glowDot, loadStyles, openNight, prefersStill, seeded } from "./anniversary.js?v=1.11.0";

const FOUND_KEY = "chatlume-lights";

/** 1 on 10 February 2027, 365 on 9 February 2028. Whole days, so clock changes don't matter. */
export function dayOfSecondYear(date) {
    const day = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
    return (day - Date.UTC(2027, 1, 10)) / 86400000 + 1;
}

/** Which of `count` places a day gets. Neighbouring days never share one, and all get a turn. */
export function placeFor(day, count) {
    const divides = (a, b) => (b ? divides(b, a % b) : a);
    // Far enough to look random, and sharing no divisor with the count.
    let step = Math.max(1, Math.round(count * 0.618));
    while (divides(step, count) !== 1) step += 1;
    return (day * step) % count;
}

const TWO = [
    ...Array.from({ length: 13 }, (_, step) => {
        const angle = Math.PI * (1.05 + (step / 12) * 1.13);
        return [Math.cos(angle) * 0.23, -0.17 + Math.sin(angle) * 0.2];
    }),
    [-0.23, 0.47], [0.25, 0.47]
];

/** Whether a point is inside the "2": near enough to the line a pen would draw. */
export function insideTwo(x, y) {
    return TWO.slice(1).some(([toX, toY], index) => {
        const [fromX, fromY] = TWO[index];
        const [sideX, sideY] = [toX - fromX, toY - fromY];
        const along = clamp(((x - fromX) * sideX + (y - fromY) * sideY) / (sideX ** 2 + sideY ** 2));
        return Math.hypot(x - fromX - sideX * along, y - fromY - sideY * along) <= 0.085;
    });
}

/** Every light's place in the picture and the day it is lit. */
export function layoutYear() {
    const random = seeded(20280209);
    const points = drawNumber(random, insideTwo);
    const days = points.map((_, index) => index + 1);
    for (let last = days.length - 1; last > 0; last -= 1) {
        const other = Math.floor(random() * (last + 1));
        [days[last], days[other]] = [days[other], days[last]];
    }
    return points.map(([x, y], index) => ({
        x, y, day: days[index], delay: random(), sway: random() * Math.PI * 2, size: 0.8 + random() * 0.5
    }));
}

/** The days this browser has found a light on, with today's added. */
function remember(day) {
    const found = new Set([day]);
    try {
        const kept = JSON.parse(localStorage.getItem(FOUND_KEY) || "[]");
        if (Array.isArray(kept)) kept.filter((other) => Number.isInteger(other) && other >= 1 && other <= day).forEach((other) => found.add(other));
        if (localStorage.getItem(SEEN_KEY) === "1") found.add(1); // was here for the candle
        localStorage.setItem(FOUND_KEY, JSON.stringify([...found].sort((a, b) => a - b)));
    } catch { /* no memory: today's light is still theirs */ }
    return found;
}

export function wordsFor(day, found) {
    const yours = found === 1 ? "The green one is yours: you found it." : `The ${found} green ones are yours: you found them.`;
    const rest = day >= LIGHTS
        ? "This was the last one. Thank you for a second year."
        : "One more is lit each day, until 9 February 2028.";
    return { title: `Light ${day} of ${LIGHTS}`, span: "The second year of ChatLume", text: `${rest} ${yours}`, button: "Good night" };
}

/** Opens the sky for `day`; its light sets off from `from`, a point on the screen. */
export function showYear(day, from, { still = prefersStill() } = {}) {
    const found = remember(day);
    const words = wordsFor(day, found.size);
    // Theirs are drawn last and a little larger, or a full picture hides them.
    const lights = layoutYear().sort((a, b) => found.has(a.day) - found.has(b.day));
    const amber = glowDot("255, 205, 110");
    const green = glowDot("70, 224, 160");

    function draw(g, width, height, time, gone) {
        const size = Math.min(width * 0.3, height * 0.2);
        const centre = [width / 2, height * 0.35];
        const base = Math.max(9, size * 0.115);
        lights.forEach((light) => {
            const home = [centre[0] + light.x * size, centre[1] + light.y * size];
            const across = base * light.size;
            if (light.day > day) {
                g.globalAlpha = 0.34 * clamp((time - 0.4 - light.delay * 0.8) / 0.9);
                g.fillStyle = "#8d98a3";
                g.beginPath();
                g.arc(home[0], home[1], Math.max(0.8, across * 0.075), 0, Math.PI * 2);
                g.fill();
                return;
            }
            const today = light.day === day;
            const travel = today ? easeInOut(clamp((time - 0.5) / 1.9)) : 1;
            const shine = today ? 1 : easeOut(clamp((time - 0.5 - light.delay) / 0.9));
            const twinkle = still || today ? 1 : 0.84 + 0.16 * Math.sin(time * 2.2 + light.sway * 3);
            const theirs = found.has(light.day);
            const pulse = today ? 2.2 + (still ? 0 : 0.3 * Math.sin(time * 2.6)) : theirs ? 1.7 : 1;
            const x = from.x + (home[0] - from.x) * travel;
            const y = from.y + (home[1] - from.y) * travel - Math.sin(travel * Math.PI) * height * 0.08;
            g.globalAlpha = shine * twinkle * (1 - clamp(gone / 0.8));
            g.drawImage(theirs ? green : amber, x - (across * pulse) / 2, y - (across * pulse) / 2, across * pulse, across * pulse);
        });
    }

    return openNight({
        words: `
            <h2 id="candle-title">${words.title}</h2>
            <p class="candle-span">${words.span}</p>
            <p>${words.text}</p>`,
        button: words.button,
        settled: 2.4,
        leave: 0.8,
        still,
        draw
    });
}

/** Sentences that can lose their full stop: visible prose, with no link right at the end. */
function sentences() {
    return [...document.querySelectorAll("p")].filter((paragraph) => {
        const last = paragraph.lastChild;
        return last?.nodeType === Node.TEXT_NODE
            && /\S.{8,}\.\s*$/.test(last.data)
            && paragraph.offsetParent
            && !paragraph.closest("nav, footer, details, dialog, [aria-hidden], [data-beam]");
    });
}

/** Called by site.js on every day of the year. */
export async function hideLight(on = dayOfSecondYear(new Date())) {
    const day = Math.max(1, Math.min(LIGHTS, on));
    const places = sentences();
    if (typeof HTMLDialogElement !== "function" || !places.length) return;
    await loadStyles();

    const place = places[placeFor(day, places.length)];
    place.lastChild.data = place.lastChild.data.trimEnd();
    const light = document.createElement("button");
    light.type = "button";
    light.className = "year-light";
    light.setAttribute("aria-label", "A small light");
    light.addEventListener("click", async () => {
        const { left, bottom } = light.getBoundingClientRect();
        await showYear(day, { x: left, y: bottom });
        light.focus({ preventScroll: true });
    });
    place.append(light);
}
