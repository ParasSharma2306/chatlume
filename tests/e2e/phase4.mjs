// Phase 4 browser checks: the home page, the sample chat and the search list
// (E2E_PART=site), then 10 February 2027 (day) and the year after it (year), in a
// browser whose clock says so.
import { launch, sleep } from "./cdp.mjs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const BASE = "http://127.0.0.1:8765";
const PORT = Number(process.env.CDP_PORT) || 9336;
const OUT = join(dirname(fileURLToPath(import.meta.url)), "out");
const results = [];
const check = (name, ok, detail = "") => {
    results.push({ name, ok });
    console.log(`${ok ? "PASS" : "FAIL"} ${name}${!ok && detail ? ` — ${detail}` : ""}`);
};

const { page, close } = await launch({ port: PORT, shots: join(OUT, "shots") });
let clock = null;
/** Every page loaded from here on starts at this local time and runs on from it. */
async function setClock(local) {
    if (clock) await page.send("Page.removeScriptToEvaluateOnNewDocument", { identifier: clock });
    ({ identifier: clock } = await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `(() => {
        const Real = Date; const shift = new Real(${JSON.stringify(local)}).getTime() - Real.now();
        window.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + shift); } static now() { return Real.now() + shift; } };
        window.__requests = []; new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__requests.push(e.name))).observe({ type: "resource", buffered: true });
    })()` }));
}
const forget = () => page.eval(`localStorage.clear()`);
const candle = () => page.eval(`!!document.querySelector("dialog.candle[open]")`);
const flame = () => page.eval(`!!document.querySelector(".candle-again")`);
const loadedIt = () => page.eval(`window.__requests.some((name) => /anniversary/.test(name))`);

const PART = process.env.E2E_PART || "";
try {
    if (["", "site"].includes(PART)) {
        // ── Home page ──
        await page.goto(`${BASE}/index.html`);
        check("home: headline", await page.eval(`document.querySelector("h1").textContent === "Shed light on your chats."`));
        check("home: the trailer is in the hero and plays by itself, muted", await page.eval(`(async () => { const v = document.querySelector(".hero video"); for (let i = 0; i < 30 && !v.currentTime; i++) await new Promise((r) => setTimeout(r, 100)); return v.muted && !v.paused && v.currentTime > 0; })()`));
        await page.eval(`document.querySelector("[data-beam]").scrollIntoView({ block: "center", behavior: "instant" })`);
        await sleep(2400);
        check("home: scrolled away from, the trailer rests", await page.eval(`document.querySelector(".hero video").paused`));
        check("home: the light settles where the slider is", await page.eval(`document.querySelector("[data-beam]").style.getPropertyValue("--at") === "58%"`));
        await page.eval(`document.querySelector(".beam-range").focus()`);
        await page.key("ArrowRight");
        check("home: arrow keys move the light", await page.eval(`document.querySelector("[data-beam]").style.getPropertyValue("--at") === "59%"`));
        await page.click("[data-demo-anonymize]");
        check("home: anonymize demo hides the names", await page.eval(`/Person A/.test(document.querySelector(".mini-chat").innerText) && !/Dikshita|Paras|7700/.test(document.querySelector(".mini-chat").innerText)`));
        check("home: every local link leads somewhere", (await page.eval(`(async () => { const bad = []; for (const a of new Set([...document.querySelectorAll("a[href]")].map((a) => a.href).filter((h) => h.startsWith(location.origin)))) { const r = await fetch(a); if (!r.ok) bad.push(a); } return bad.join(", "); })()`)) === "");

        // ── Sample chat ──
        await page.goto(`${BASE}/public/viewer.html?sample=1`);
        await page.waitFor(`/messages/.test(document.getElementById("header-meta").textContent)`);
        check("sample: opens as Paras and Dikshita's chat", await page.eval(`document.querySelectorAll("#message-list .msg-row.sent").length > 0 && /Dikshita/.test(document.getElementById("header-name").textContent)`));
        check("sample: leaves a clean address", await page.eval(`location.search === ""`));
        check("sample: nothing is stored", await page.eval(`localStorage.getItem("chatlume-persist-used") === null`));
        await page.eval(`document.getElementById("open-stats").click()`);
        await sleep(500);
        await page.eval(`document.querySelector("#insights button.day").click()`);
        const day = await page.eval(`document.querySelector("#insights .calendar-day strong").textContent`);
        await page.eval(`document.querySelector("#insights [data-open-day]").click()`);
        await sleep(700);
        check("sample: a calendar day opens in the chat", Boolean(day) && await page.eval(`!document.getElementById("stats-drawer").classList.contains("open") && document.querySelectorAll("#message-list .msg-row").length > 0`), day);

        // ── Search list ──
        await page.eval(`document.getElementById("search-toggle").click()`);
        await page.eval(`(() => { const i = document.getElementById("live-search"); i.value = "KÀZOO"; i.dispatchEvent(new Event("input", { bubbles: true })); })()`);
        await sleep(700);
        await page.click("#search-list-toggle");
        const hits = await page.eval(`(() => { const b = [...document.querySelectorAll("#search-results [data-result]")]; return { rows: b.length, count: document.getElementById("search-counter").innerText, marked: b.every((e) => e.querySelector(".hl")), current: b.findIndex((e) => e.hasAttribute("aria-current")) }; })()`);
        check("search: the list holds every match, highlighted, accents ignored", hits.rows > 3 && hits.count === `1/${hits.rows}` && hits.marked && hits.current === 0, JSON.stringify(hits));
        await page.screenshot("search-list");
        await page.click('#search-results [data-result="2"]');
        await sleep(500);
        check("search: choosing a result goes to it", await page.eval(`document.getElementById("search-counter").innerText.startsWith("3/") && !!document.querySelector("#message-list .hl")`));
        await page.eval(`document.getElementById("search-close").click()`);
        check("search: closing takes the list along", await page.eval(`document.getElementById("search-results").hidden`));

    }

    if (["", "day"].includes(PART)) {
        // ── The day before, and midnight ──
        await setClock("2027-02-09T12:00:00");
        await page.goto(`${BASE}/index.html`);
        await sleep(1300);
        check("9 Feb: nothing shows and nothing is fetched", !(await candle()) && !(await flame()) && !(await loadedIt()));
        await setClock("2027-02-09T23:59:58");
        await page.goto(`${BASE}/index.html`);
        check("9 Feb 23:59: still nothing", !(await candle()));
        await sleep(3800);
        check("midnight: an open page lights the candle by itself", await candle());

        // ── The day ──
        await setClock("2027-02-10T09:00:00");
        await page.goto(`${BASE}/index.html`);
        await sleep(1500);
        check("10 Feb: not twice in one browser, but the flame is there", !(await candle()) && (await flame()));
        await forget();
        await page.goto(`${BASE}/public/viewer.html`);
        await sleep(1200);
        check("10 Feb: the viewers are left alone", !(await candle()) && !(await loadedIt()));
        await page.goto(`${BASE}/public/how-to-export.html`);
        await sleep(900);
        check("10 Feb: a guide gets the flame, not the show", !(await candle()) && (await flame()));
        await page.goto(`${BASE}/index.html`);
        await page.waitFor(`!!document.querySelector("dialog.candle[open]")`);
        await sleep(2600);
        await page.screenshot("candle-rising");
        await sleep(4600);
        await page.screenshot("candle-lit");
        check("10 Feb: the words and the button are readable", await page.eval(`(() => { const w = document.querySelector(".candle-words"), b = w.querySelector("button").getBoundingClientRect(); return getComputedStyle(w).opacity === "1" && b.bottom < innerHeight && /One year/.test(w.innerText); })()`));
        check("10 Feb: focus is on the button", await page.eval(`document.activeElement === document.querySelector(".candle button")`));
        await page.click(".candle button");
        await sleep(600);
        await page.screenshot("candle-out");
        await sleep(1500);
        check("10 Feb: blown out, the page is back with a flame by the logo", !(await candle()) && (await flame()) && (await page.eval(`!document.querySelector("dialog")`)));
        await page.click(".candle-again");
        await sleep(300);
        const again = await candle();
        await page.key("Escape");
        await sleep(2000);
        check("10 Feb: the flame plays it again, Escape ends it", again && !(await candle()));

        // Phone, reduced motion
        await forget();
        await page.viewport(375, 740, { mobile: true, touch: true });
        await page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
        await page.goto(`${BASE}/index.html`);
        await page.waitFor(`!!document.querySelector("dialog.candle[open]")`);
        await sleep(300);
        check("reduced motion: everything is there at once", await page.eval(`getComputedStyle(document.querySelector(".candle-words")).opacity === "1" && document.querySelector(".candle button").getBoundingClientRect().bottom < innerHeight`));
        await page.screenshot("candle-still-375");
        await page.click(".candle button");
        await sleep(200);
        check("reduced motion: it closes at once", !(await candle()));
    }

    if (["", "year"].includes(PART)) {
        // ── The second year ──
        const light = () => page.eval(`(() => { const l = document.querySelector(".year-light"); return l && l.parentElement.textContent.trim(); })()`);
        const visit = async (day, path = "index.html") => {
            await setClock(`${day}T09:00:00`);
            await page.goto(`${BASE}/${path}`);
            await sleep(700);
            return light();
        };
        const first = await visit("2027-02-11");
        check("11 Feb 2027: no candle, one sentence ends in a light", !(await candle()) && !(await flame()) && /\.$/.test(first || ""), String(first));
        check("the light takes no room in the line", await page.eval(`(() => { const l = document.querySelector(".year-light"), p = l.parentElement, before = p.offsetHeight; l.style.display = "none"; const same = p.offsetHeight === before; l.style.display = ""; return same; })()`));
        const next = await visit("2027-02-12");
        check("12 Feb 2027: it moved to another sentence", next && next !== first, String(next));
        await page.eval(`document.querySelector(".year-light").scrollIntoView({ block: "center" })`);
        await page.screenshot("year-light");
        await page.click(".year-light");
        await sleep(3000);
        await page.screenshot("year-day-3");
        const words = await page.eval(`document.querySelector(".candle-words")?.innerText`);
        check("following it opens the sky", (await candle()) && /Light 3 of 365/.test(words) && /green one is yours/.test(words), words);
        await page.key("Escape");
        await sleep(1200);
        check("Escape brings the page back, focus on the light", !(await candle()) && await page.eval(`document.activeElement === document.querySelector(".year-light")`));
        await visit("2027-08-28", "public/how-it-works.html");
        await page.click(".year-light");
        await sleep(3000);
        await page.screenshot("year-day-200");
        const later = await page.eval(`document.querySelector(".candle-words")?.innerText`);
        check("day 200: finds add up across pages", /Light 200 of 365/.test(later) && /The 2 green ones/.test(later) && await page.eval(`localStorage.getItem("chatlume-lights") === "[3,200]"`), later);
        const guides = [];
        for (const path of ["privacy.html", "sponsors.html", "public/how-to-use.html", "public/how-to-export.html", "public/how-to-export-instagram.html"]) guides.push(Boolean(await visit("2027-06-15", path)));
        check("every page with sentences has one", guides.every(Boolean), guides.join());
        await visit("2027-06-15", "public/viewer.html");
        check("the viewers are left alone", !(await light()) && !(await page.eval(`window.__requests.some((name) => /second-year|anniversary/.test(name))`)));

        // Phone, light theme, reduced motion, last day
        await page.viewport(375, 740, { mobile: true, touch: true });
        await page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
        await page.eval(`localStorage.setItem("chatlume-theme", "light")`);
        await visit("2028-02-09");
        await page.eval(`document.querySelector(".year-light").scrollIntoView({ block: "center" })`);
        await sleep(200);
        await page.screenshot("year-light-375");
        await page.click(".year-light");
        await sleep(300);
        await page.screenshot("year-last-375");
        check("9 Feb 2028: the last light, readable at once", await page.eval(`/Light 365 of 365/.test(document.querySelector(".candle-words").innerText) && document.querySelector(".candle button").getBoundingClientRect().bottom < innerHeight`));
        await page.click(".candle button");
        await sleep(200);
        check("reduced motion: it closes at once", !(await candle()));
        const over = await visit("2028-02-10");
        check("10 Feb 2028: gone, and nothing is fetched", !over && !(await candle()) && !(await page.eval(`window.__requests.some((name) => /second-year|anniversary/.test(name))`)));
    }

    const errors = page.logs.filter((l) => /exception|error/.test(l.type) && !/umami|producthunt|githubusercontent|favicon|net::ERR|Failed to load resource/.test(l.text));
    check("no page exceptions / console errors", errors.length === 0, JSON.stringify(errors.slice(0, 5)));
} catch (error) {
    check("harness", false, error.stack);
} finally {
    await close();
    const failed = results.filter((result) => !result.ok);
    console.log(`\n${results.length - failed.length}/${results.length} passed`);
    process.exitCode = failed.length ? 1 : 0;
}
