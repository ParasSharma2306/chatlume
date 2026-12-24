/**
 * ============================================================================
 * One year of ChatLume
 * ============================================================================
 * For 10 February 2027 only. site.js imports this file on that day (the
 * visitor's own date) and never before, so nothing about it loads, shows or
 * runs on any other day.
 *
 * The page goes dark and a flame is lit. 365 lights rise from it, one for each
 * day, and settle into a chat bubble with a "1" in it: the flame turns out to
 * be the candle on top. Twelve of the lights are green, one for each month.
 * Blowing the candle out (or Escape) puts everything back.
 *
 * It plays by itself once per browser, on the home page. After that a small
 * flame beside the logo plays it again until the day is over. The viewers are
 * left alone: someone reading a chat shouldn't be interrupted.
 *
 * Every position is a function of time, so there is no simulation to drift,
 * and reduced motion simply draws the last frame.
 *
 * second-year.js takes over the next morning and borrows the night sky.
 * ============================================================================
 */

export const MESSAGE = {
    title: "One year of ChatLume",
    span: "10 February 2026 to 10 February 2027",
    text: "365 lights, one for each day. Thank you for spending some of them here.",
    button: "Blow out the candle",
    again: "Light the candle again"
};

export const LIGHTS = 365;
const OUTLINE = 200; // lights in the bubble; the rest fill the number
export const SEEN_KEY = "chatlume-first-candle";

// Seconds into the sequence.
const LIT = 0.5;
const RISE = 1.3;
const GATHER = 3.6;
const SETTLED = 6.2;

export function seeded(seed) {
    let value = seed;
    return () => {
        value = (value * 16807) % 2147483647;
        return value / 2147483647;
    };
}

/** `count` points evenly spaced along a closed line of [x, y] corners. */
function along(corners, count) {
    const sides = corners.map((from, index) => {
        const to = corners[(index + 1) % corners.length];
        return { from, to, length: Math.hypot(to[0] - from[0], to[1] - from[1]) };
    });
    const total = sides.reduce((sum, side) => sum + side.length, 0);
    let side = 0;
    let passed = 0;
    return Array.from({ length: count }, (_, index) => {
        const at = (index / count) * total;
        while (at > passed + sides[side].length) passed += sides[side++].length;
        const { from, to, length } = sides[side];
        const share = (at - passed) / length;
        return [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share];
    });
}

/** The bubble's outline: a rounded box with a tail at the lower left. */
function bubbleCorners() {
    const [halfWidth, top, bottom, radius] = [1.2, -1.1, 0.8, 0.42];
    const corners = [];
    const arc = (x, y, from) => {
        for (let step = 0; step <= 10; step += 1) {
            const angle = from + (step / 10) * (Math.PI / 2);
            corners.push([x + Math.cos(angle) * radius, y + Math.sin(angle) * radius]);
        }
    };
    arc(-halfWidth + radius, top + radius, Math.PI);
    arc(halfWidth - radius, top + radius, -Math.PI / 2);
    arc(halfWidth - radius, bottom - radius, 0);
    corners.push([-0.35, bottom], [-0.86, bottom + 0.36], [-0.78, bottom]);
    arc(-halfWidth + radius, bottom - radius, Math.PI / 2);
    return corners;
}

/** Whether a point is inside the "1": a stem, a flag and a foot. */
export function insideOne(x, y) {
    const stem = x >= -0.1 && x <= 0.12 && y >= -0.42 && y <= 0.5;
    const flag = x >= -0.34 && x <= -0.08 && Math.abs(y - (-0.3 - (x + 0.1) * 0.75)) <= 0.1;
    const foot = x >= -0.3 && x <= 0.32 && y >= 0.4 && y <= 0.56;
    return stem || flag || foot;
}

/**
 * LIGHTS points in units of the figure's size, around its centre: the bubble,
 * then a number inside it, given as a test for "is this point in the number".
 */
export function drawNumber(random, inside) {
    const number = [];
    while (number.length < LIGHTS - OUTLINE) {
        // Best of a few candidates: random enough to look lit, never clumped.
        let best = null;
        let bestGap = -1;
        for (let tries = 0; tries < 14;) {
            const point = [random() * 0.7 - 0.36, random() * 1 - 0.43];
            if (!inside(...point)) continue;
            tries += 1;
            const gap = number.reduce((least, other) => Math.min(least, Math.hypot(other[0] - point[0], other[1] - point[1])), 9);
            if (gap > bestGap) [best, bestGap] = [point, gap];
        }
        number.push(best);
    }
    return [...along(bubbleCorners(), OUTLINE), ...number];
}

/** Where every light ends up, and what sets it apart on the way there. */
export function layoutLights() {
    const random = seeded(20270210);
    return drawNumber(random, insideOne).map(([x, y], index) => ({
        x, y,
        scatterX: random(), scatterY: random(),
        delay: random(), sway: random() * Math.PI * 2, size: 0.7 + random() * 0.6,
        green: index % 31 === 0 // twelve of them
    }));
}

export const clamp = (value) => Math.max(0, Math.min(1, value));
export const easeOut = (t) => 1 - (1 - t) ** 3;
export const easeInOut = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

/** A soft dot, drawn once and stamped 365 times a frame. */
export function glowDot(color) {
    const dot = document.createElement("canvas");
    dot.width = dot.height = 64;
    const g = dot.getContext("2d");
    const glow = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    glow.addColorStop(0, "#fffdf5");
    glow.addColorStop(0.14, `rgba(${color}, 1)`);
    glow.addColorStop(0.4, `rgba(${color}, 0.24)`);
    glow.addColorStop(1, `rgba(${color}, 0)`);
    g.fillStyle = glow;
    g.fillRect(0, 0, 64, 64);
    return dot;
}

function drawFlame(g, x, y, height, time) {
    const lean = Math.sin(time * 5.1) * 0.05 + Math.sin(time * 11.7) * 0.03;
    const tall = height * (1 + Math.sin(time * 8.3) * 0.045 + Math.sin(time * 17.1) * 0.025);
    const halo = g.createRadialGradient(x, y - tall * 0.45, 0, x, y - tall * 0.45, height * 6);
    halo.addColorStop(0, "rgba(255, 196, 92, 0.38)");
    halo.addColorStop(0.3, "rgba(255, 170, 70, 0.1)");
    halo.addColorStop(1, "rgba(255, 150, 50, 0)");
    g.fillStyle = halo;
    g.fillRect(x - height * 6, y - height * 7, height * 12, height * 13);

    const drop = (scale, colour) => {
        const [w, h] = [tall * 0.27 * scale, tall * scale];
        const tip = x + lean * tall;
        g.fillStyle = colour;
        g.beginPath();
        g.moveTo(tip, y - h);
        g.bezierCurveTo(x + w * 0.5, y - h * 0.68, x + w * 1.25, y - h * 0.4, x + w * 0.8, y - h * 0.12);
        g.bezierCurveTo(x + w * 0.5, y + h * 0.03, x - w * 0.5, y + h * 0.03, x - w * 0.8, y - h * 0.12);
        g.bezierCurveTo(x - w * 1.25, y - h * 0.4, x - w * 0.5, y - h * 0.68, tip, y - h);
        g.fill();
    };
    drop(1, "rgba(255, 158, 46, 0.92)");
    drop(0.72, "#ffd479");
    drop(0.42, "#fffbea");
}

/** Smoke from the wick, `age` seconds after the flame went out. */
function drawSmoke(g, x, y, size, age) {
    for (let puff = 0; puff < 14; puff += 1) {
        const t = clamp((age - puff * 0.045) / 1.5);
        if (!t || t === 1) continue;
        g.fillStyle = `rgba(200, 205, 210, ${0.13 * (1 - t)})`;
        g.beginPath();
        g.arc(x + Math.sin(t * 5 + puff * 0.4) * size * 0.16 * t, y - t * size * 1.3, size * (0.02 + t * 0.09), 0, Math.PI * 2);
        g.fill();
    }
}

export function loadStyles() {
    return new Promise((resolve, reject) => {
        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = new URL("../css/anniversary.css?v=1.11.0", import.meta.url).href;
        link.onload = resolve;
        link.onerror = reject;
        document.head.append(link);
    });
}

let open = false;

/**
 * Turns the page into a night sky with a few words under it, and resolves once
 * it is closed and the page is back.
 *
 * @param {Object}   options
 * @param {string}   options.words    Markup: a heading with id "candle-title", then paragraphs.
 * @param {string}   options.button   What the closing button says.
 * @param {number}   options.settled  Seconds until the picture is complete.
 * @param {number}   options.leave    Seconds the way out takes.
 * @param {boolean}  options.still    Draw only the finished picture.
 * @param {Function} options.draw     (canvas context, width, height, seconds in, seconds since closing).
 */
export function openNight({ words, button, settled, leave, still, draw }) {
    if (open) return Promise.resolve();
    open = true;

    const dialog = document.createElement("dialog");
    dialog.className = "candle";
    dialog.setAttribute("aria-labelledby", "candle-title");
    dialog.innerHTML = `
        <canvas aria-hidden="true"></canvas>
        <div class="candle-words">
            ${words}
            <button type="button">${button}</button>
        </div>`;
    dialog.style.setProperty("--words-at", still ? "0s" : `${settled - 0.9}s`);
    dialog.style.setProperty("--leave", `${leave}s`);
    document.body.append(dialog);
    dialog.showModal();

    const canvas = dialog.querySelector("canvas");
    const g = canvas.getContext("2d");
    let [width, height, frame, started, out] = [0, 0, 0, 0, 0];

    function paint(time, gone) {
        g.globalCompositeOperation = "source-over";
        g.globalAlpha = 1;
        g.clearRect(0, 0, width, height);
        g.globalCompositeOperation = "lighter";
        draw(g, width, height, time, gone);
    }

    function resize() {
        const ratio = Math.min(2, window.devicePixelRatio || 1);
        width = window.innerWidth;
        height = window.innerHeight;
        canvas.width = width * ratio;
        canvas.height = height * ratio;
        g.setTransform(ratio, 0, 0, ratio, 0, 0);
        if (still) paint(settled + 1, 0);
    }

    function tick(now) {
        started = started || now;
        paint((now - started) / 1000, out ? (now - out) / 1000 : 0);
        frame = requestAnimationFrame(tick);
    }

    window.addEventListener("resize", resize);
    resize();
    if (!still) frame = requestAnimationFrame(tick);

    return new Promise((resolve) => {
        function finish() {
            if (!open) return;
            cancelAnimationFrame(frame);
            window.removeEventListener("resize", resize);
            open = false;
            dialog.close();
            dialog.remove();
            resolve();
        }
        function goOut() {
            if (out) return;
            out = performance.now();
            dialog.classList.add("is-out");
            window.setTimeout(finish, still ? 0 : leave * 1000 + 100);
        }
        dialog.querySelector("button").addEventListener("click", goOut);
        // Escape, or Back on Android. Left alone the browser drops the dialog at
        // once, mid-flame; it may still insist, and then "close" tidies up.
        dialog.addEventListener("keydown", (event) => {
            if (event.key !== "Escape") return;
            event.preventDefault();
            goOut();
        });
        dialog.addEventListener("cancel", (event) => {
            event.preventDefault();
            goOut();
        });
        dialog.addEventListener("close", finish);
        // Until the words are up there is no button to aim for: any tap will do.
        canvas.addEventListener("click", goOut);
    });
}

export const prefersStill = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Shows the candle and resolves once it is out and the page is back. */
export function lightCandle({ still = prefersStill() } = {}) {
    const lights = layoutLights();
    const amber = glowDot("255, 205, 110");
    const green = glowDot("70, 224, 160");

    function draw(g, width, height, time, gone) {
        const size = Math.min(width * 0.3, height * 0.2);
        const centre = [width / 2, height * 0.35];
        const wick = [centre[0] + size * 0.01, centre[1] - size * 0.44];
        const flame = clamp((time - LIT) / 0.5) * (gone ? 1 - clamp(gone / 0.18) : 1);
        lights.forEach((light) => {
            const rise = easeOut(clamp((time - RISE - light.delay * 1.1) / 1.6));
            if (!rise) return;
            const gather = easeInOut(clamp((time - GATHER - light.delay * 0.9) / 1.7));
            const free = [
                wick[0] + (light.scatterX * width - wick[0]) * rise + Math.sin(time * 0.9 + light.sway) * 9 * rise,
                wick[1] + (light.scatterY * height * 0.96 - wick[1]) * rise + Math.cos(time * 0.7 + light.sway) * 9 * rise
            ];
            const home = [centre[0] + light.x * size, centre[1] + light.y * size];
            const drift = easeOut(clamp((gone - light.delay * 0.25) / 1.5));
            const x = free[0] + (home[0] - free[0]) * gather + Math.sin(light.sway) * drift * size * 0.5;
            const y = free[1] + (home[1] - free[1]) * gather - drift * size * (0.3 + light.delay * 0.7);
            const twinkle = still ? 1 : 0.84 + 0.16 * Math.sin(time * 2.2 + light.sway * 3);
            const across = Math.max(9, size * 0.115) * light.size * (1.25 - 0.25 * gather);
            g.globalAlpha = twinkle * Math.min(1, rise * 2) * (1 - drift);
            g.drawImage(light.green ? green : amber, x - across / 2, y - across / 2, across, across);
        });

        g.globalAlpha = 1;
        if (flame > 0) drawFlame(g, wick[0], wick[1], size * 0.42 * flame, still ? 0 : time);
        g.globalCompositeOperation = "source-over";
        if (gone && !still) drawSmoke(g, wick[0], wick[1], size, gone);
    }

    return openNight({
        words: `
            <h2 id="candle-title">${MESSAGE.title}</h2>
            <p class="candle-span">${MESSAGE.span}</p>
            <p>${MESSAGE.text}</p>`,
        button: MESSAGE.button,
        settled: SETTLED,
        leave: 1.6,
        still,
        draw
    });
}

function addFlame() {
    const logo = document.querySelector(".landing-nav .logo");
    if (!logo || document.querySelector(".candle-again")) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "candle-again";
    button.title = MESSAGE.again;
    button.setAttribute("aria-label", MESSAGE.again);
    button.innerHTML = '<svg viewBox="0 0 24 32" aria-hidden="true"><path fill="#ff9e2e" d="M12 1c1 6 9 10 9 19a9 9 0 0 1-18 0C3 11 11 7 12 1z"/><path fill="#ffd479" d="M12 11c.7 4 5.5 6 5.5 11.5a5.5 5.5 0 0 1-11 0C6.5 17 11.3 15 12 11z"/><path fill="#fffbea" d="M12 19c.4 2 2.8 3 2.8 5.7a2.8 2.8 0 0 1-5.6 0C9.2 22 11.6 21 12 19z"/></svg>';
    button.addEventListener("click", () => lightCandle());
    logo.after(button);
}

function remember() {
    try {
        const seen = localStorage.getItem(SEEN_KEY) === "1";
        localStorage.setItem(SEEN_KEY, "1");
        return seen;
    } catch {
        return true; // no memory: the flame by the logo is enough, never a loop
    }
}

/** Called by site.js on the day. `home`: whether this page may play it by itself. */
export async function celebrate({ home }) {
    if (typeof HTMLDialogElement !== "function" || !document.querySelector(".landing-nav")) return;
    await loadStyles();
    if (home && !remember()) {
        // Give the page a moment to be itself, and wait for a tab in the background.
        await new Promise((resolve) => { window.setTimeout(resolve, 900); });
        while (document.visibilityState === "hidden") {
            await new Promise((resolve) => { document.addEventListener("visibilitychange", resolve, { once: true }); });
        }
        await lightCandle();
    }
    addFlame();
}
