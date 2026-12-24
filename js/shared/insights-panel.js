/**
 * ============================================================================
 * Insights panel
 * ============================================================================
 * Draws the figures from insights.js into the Analytics drawer: headline
 * facts, who says how much, when the chat is active, and a year of days where
 * any day can be opened in the chat.
 *
 * Every chart is one series in one colour, says its main point in words
 * above the plot, and has its numbers in a table below it.
 * ============================================================================
 */
import { $, escapeAttribute, escapeHtml } from "./dom.js?v=1.11.0";
import { dateOfKey, describeDuration, onThisDay, shadeBounds, shadeOf, yearsOf } from "./insights.js?v=1.11.0";

const longDate = (key) => dateOfKey(key).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
const shortDate = (key) => dateOfKey(key).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
const plural = (count, one, many = `${one}s`) => `${count.toLocaleString()} ${count === 1 ? one : many}`;
const hourLabel = (hour) => new Date(2000, 0, 1, hour).toLocaleTimeString(undefined, { hour: "numeric" });
const weekdayLabel = (day, style) => new Date(2023, 0, 1 + day).toLocaleDateString(undefined, { weekday: style }); // 1 Jan 2023 was a Sunday
const monthLabel = (month, style) => new Date(2000, month, 1).toLocaleDateString(undefined, { month: style });

/** Which day the visitor's locale starts the week on (0 = Sunday). */
function firstWeekday() {
    try {
        const locale = new Intl.Locale(navigator.language);
        const info = locale.getWeekInfo?.() || locale.weekInfo;
        return info ? info.firstDay % 7 : 1;
    } catch {
        return 1;
    }
}

/**
 * @param {Object}   options
 * @param {string}   options.id         The container's element id.
 * @param {Function} options.nameFor    Display name for a sender (Anonymize mode).
 * @param {Function} options.onOpenDay  ({ key, firstId }) → show that day in the chat.
 */
export function createInsightsPanel({ id, nameFor, onOpenDay }) {
    let insights = null;
    let year = 0;
    let selected = "";
    let bound = false;

    function render(data) {
        const root = $(id);
        if (!root) return;
        insights = data;
        bind(root);
        if (!data?.people.length) {
            root.innerHTML = "";
            return;
        }
        const years = yearsOf(data.days);
        if (!years.includes(year)) year = years[0] || 0;
        if (!data.days.has(selected)) selected = "";
        root.innerHTML = [facts(data), people(data), data.activeDays ? when(data) : "", data.activeDays ? calendar(data, years) : "", anniversaryDays(data)].join("");
    }

    function facts({ firstDay, lastDay, activeDays, busiestDay, streak, words, days }) {
        const rows = [["Words", words.toLocaleString()]];
        if (activeDays) {
            rows.push(["First message", shortDate(firstDay)], ["Latest message", shortDate(lastDay)], ["Days with messages", activeDays.toLocaleString()]);
            rows.push(["Busiest day", `${shortDate(busiestDay)}, ${plural(days.get(busiestDay).count, "message")}`]);
            if (streak.length > 1) rows.push(["Longest daily streak", plural(streak.length, "day")]);
        }
        return `<dl class="insight-facts">${rows.map(([label, value]) => `<div><dt>${label}</dt><dd>${escapeHtml(value)}</dd></div>`).join("")}</dl>`;
    }

    function people({ people: list }) {
        const total = list.reduce((sum, person) => sum + person.messages, 0);
        return `<h3 class="section-label">People</h3><div class="insight-people">${list.map((person) => {
            const share = (person.messages / total) * 100;
            const detail = [
                ["Words", person.words.toLocaleString()],
                ["Words per message", person.wordsPerMessage.toFixed(1)],
                ["Media", person.media.toLocaleString()],
                ["Conversations started", person.starts.toLocaleString()],
                person.replyMs !== null && ["Typical reply time", describeDuration(person.replyMs)]
            ].filter(Boolean);
            return `<details class="insight-person">
                <summary>
                    <span class="stat-header"><span class="stat-name" dir="auto">${escapeHtml(nameFor(person.name))}</span><span class="stat-pct">${share.toFixed(share < 10 ? 1 : 0)}% · ${person.messages.toLocaleString()}</span></span>
                    <span class="progress-bg"><span class="progress-val" style="width:${share.toFixed(1)}%"></span></span>
                </summary>
                <dl class="insight-facts">${detail.map(([label, value]) => `<div><dt>${label}</dt><dd>${escapeHtml(value)}</dd></div>`).join("")}</dl>
            </details>`;
        }).join("")}</div>`;
    }

    /** One column chart. `items` are { label, full, count, tick }. */
    function columns(title, summary, items) {
        const max = Math.max(...items.map((item) => item.count), 1);
        const bars = items.map((item) => `<span class="chart-slot" data-tip="${escapeAttribute(`${item.full}: ${plural(item.count, "message")}`)}"><span class="chart-bar" style="height:${((item.count / max) * 100).toFixed(1)}%"></span></span>`).join("");
        const ticks = items.map((item) => `<span>${item.tick ? escapeHtml(item.label) : ""}</span>`).join("");
        return `<figure class="chart">
            <figcaption><strong>${title}</strong><span class="chart-note" data-default="${escapeAttribute(summary)}">${escapeHtml(summary)}</span></figcaption>
            <div class="chart-plot" role="img" aria-label="${escapeAttribute(`${title}. ${summary}. The numbers are in the table below.`)}" style="--columns:${items.length}">${bars}</div>
            <div class="chart-ticks" aria-hidden="true" style="--columns:${items.length}">${ticks}</div>
            <details class="chart-table"><summary>Show numbers</summary><table><tbody>${items.map((item) => `<tr><th scope="row">${escapeHtml(item.full)}</th><td>${item.count.toLocaleString()}</td></tr>`).join("")}</tbody></table></details>
        </figure>`;
    }

    function when({ hours, weekdays }) {
        const peakHour = hours.indexOf(Math.max(...hours));
        const byHour = hours.map((count, hour) => ({ count, label: hourLabel(hour), full: `${hourLabel(hour)} to ${hourLabel((hour + 1) % 24)}`, tick: hour % 6 === 0 }));
        const start = firstWeekday();
        const byDay = Array.from({ length: 7 }, (_, index) => (index + start) % 7)
            .map((day) => ({ count: weekdays[day], label: weekdayLabel(day, "short"), full: weekdayLabel(day, "long"), tick: true }));
        const peakDay = weekdays.indexOf(Math.max(...weekdays));
        return `<h3 class="section-label">When you talk</h3>
            ${columns("Time of day", `Busiest from ${hourLabel(peakHour)} to ${hourLabel((peakHour + 1) % 24)}`, byHour)}
            ${columns("Day of the week", `Busiest on ${weekdayLabel(peakDay, "long")}`, byDay)}`;
    }

    /**
     * A year on one card: a row per month, a cell per day. Days with messages
     * are buttons; one of them is in the tab order and arrows reach the rest.
     */
    function calendar({ days }, years) {
        const inYear = [...days.entries()].filter(([key]) => key.startsWith(`${year}-`));
        const bounds = shadeBounds(inYear.map(([, day]) => day.count));
        const total = inYear.reduce((sum, [, day]) => sum + day.count, 0);
        const focusable = selected.startsWith(`${year}-`) ? selected : inYear.map(([key]) => key).sort()[0];
        const rows = Array.from({ length: 12 }, (_, month) => {
            const length = new Date(year, month + 1, 0).getDate();
            const cells = Array.from({ length }, (__, index) => {
                const key = `${year}-${String(month + 1).padStart(2, "0")}-${String(index + 1).padStart(2, "0")}`;
                const day = days.get(key);
                if (!day) return `<span class="day"></span>`;
                return `<button type="button" class="day" data-day="${key}" data-shade="${shadeOf(day.count, bounds)}" tabindex="${key === focusable ? 0 : -1}" aria-pressed="${key === selected}" aria-label="${escapeAttribute(`${longDate(key)}, ${plural(day.count, "message")}`)}"></button>`;
            }).join("");
            return `<span class="month" aria-hidden="true">${escapeHtml(monthLabel(month, "narrow"))}</span><div class="month-days">${cells}</div>`;
        }).join("");
        const at = years.indexOf(year);
        return `<h3 class="section-label">Day by day</h3>
            <figure class="chart calendar">
                <figcaption>
                    <span class="calendar-year">
                        <button type="button" data-year-step="1" aria-label="Previous year"${at >= years.length - 1 ? " disabled" : ""}><i class="ph ph-caret-left" aria-hidden="true"></i></button>
                        <strong>${year}</strong>
                        <button type="button" data-year-step="-1" aria-label="Next year"${at <= 0 ? " disabled" : ""}><i class="ph ph-caret-right" aria-hidden="true"></i></button>
                    </span>
                    <span class="chart-note">${plural(total, "message")} on ${plural(inYear.length, "day")}</span>
                </figcaption>
                <div class="calendar-grid" role="group" aria-label="Messages per day in ${year}. Use the arrow keys to move between days.">${rows}</div>
                <div class="calendar-key" aria-hidden="true"><span>Fewer</span>${[1, 2, 3, 4].map((shade) => `<span class="day" data-shade="${shade}"></span>`).join("")}<span>More</span></div>
                <div class="calendar-day" aria-live="polite">${dayDetail()}</div>
            </figure>`;
    }

    function dayDetail() {
        const day = insights.days.get(selected);
        if (!day) return `<span>Pick a day to see it.</span>`;
        return `<span><strong>${escapeHtml(longDate(selected))}</strong>${plural(day.count, "message")}</span>
            <button type="button" class="btn-secondary" data-open-day="${selected}">Open in chat</button>`;
    }

    function anniversaryDays({ days }) {
        const matches = onThisDay(days);
        if (!matches.length) return "";
        return `<h3 class="section-label">On this day</h3><ul class="insight-days">${matches.map((day) => `<li><button type="button" data-open-day="${day.key}"><span>${escapeHtml(longDate(day.key))}</span><span>${plural(day.count, "message")}</span></button></li>`).join("")}</ul>`;
    }

    // ── Interaction ─────────────────────────────────────────────────────────

    function select(key, { focus = false } = {}) {
        const root = $(id);
        root.querySelectorAll(".day[data-day]").forEach((cell) => {
            const on = cell.dataset.day === key;
            cell.setAttribute("aria-pressed", String(on));
            cell.tabIndex = on ? 0 : -1;
            if (on && focus) cell.focus({ preventScroll: true });
        });
        selected = key;
        const detail = root.querySelector(".calendar-day");
        if (detail) detail.innerHTML = dayDetail();
    }

    function repaintCalendar(root) {
        const data = insights;
        const holder = document.createElement("div");
        holder.innerHTML = calendar(data, yearsOf(data.days));
        root.querySelector(".calendar").replaceWith(holder.querySelector(".calendar"));
    }

    /** The active day an arrow key leads to from `key`. */
    function neighbour(key, arrow) {
        const keys = [...insights.days.keys()].filter((other) => other.startsWith(`${year}-`)).sort();
        const index = keys.indexOf(key);
        if (arrow === "ArrowLeft") return keys[index - 1];
        if (arrow === "ArrowRight") return keys[index + 1];
        const step = arrow === "ArrowUp" ? -1 : 1;
        const [, month, day] = key.split("-").map(Number);
        for (let other = month + step; other >= 1 && other <= 12; other += step) {
            const inMonth = keys.filter((candidate) => Number(candidate.slice(5, 7)) === other);
            if (inMonth.length) return inMonth.reduce((best, candidate) => (Math.abs(Number(candidate.slice(8)) - day) < Math.abs(Number(best.slice(8)) - day) ? candidate : best));
        }
        return undefined;
    }

    function bind(root) {
        if (bound) return;
        bound = true;
        root.addEventListener("click", (event) => {
            const cell = event.target.closest("[data-day]");
            if (cell) return select(cell.dataset.day);
            const open = event.target.closest("[data-open-day]");
            if (open) return onOpenDay({ key: open.dataset.openDay, ...insights.days.get(open.dataset.openDay) });
            const step = event.target.closest("[data-year-step]");
            if (!step) return undefined;
            const years = yearsOf(insights.days);
            year = years[years.indexOf(year) + Number(step.dataset.yearStep)] ?? year;
            repaintCalendar(root);
            const again = root.querySelector(`[data-year-step="${step.dataset.yearStep}"]`);
            (again.disabled ? root.querySelector("[data-year-step]:not(:disabled)") : again)?.focus();
            return undefined;
        });
        root.addEventListener("keydown", (event) => {
            const cell = event.target.closest("[data-day]");
            if (!cell || !event.key.startsWith("Arrow")) return;
            event.preventDefault();
            const next = neighbour(cell.dataset.day, event.key);
            if (next) select(next, { focus: true });
        });
        // The caption doubles as the tooltip: it is always in the same place
        // and never covers the bar being read.
        const show = (event) => {
            const slot = event.target.closest?.(".chart-slot");
            const plot = event.target.closest?.(".chart-plot");
            root.querySelectorAll(".chart-note[data-default]").forEach((note) => {
                const mine = slot && plot.parentElement.contains(note);
                note.textContent = mine ? slot.dataset.tip : note.dataset.default;
            });
        };
        root.addEventListener("pointerover", show);
        root.addEventListener("pointerdown", show);
        root.addEventListener("pointerleave", show);
    }

    return { render };
}
