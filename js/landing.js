/**
 * Home page: the light beam over the raw export, and the small feature demos.
 * The page reads and works without any of it.
 */
(function () {
    "use strict";

    var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    /** A range input lies over the picture, so drag, tap and arrow keys all work. */
    function setupBeam() {
        var beam = document.querySelector("[data-beam]");
        var range = beam && beam.querySelector("input");
        if (!range) return;
        var frame = 0;
        var watcher = null;

        function paint(value) {
            beam.style.setProperty("--at", value + "%");
            range.setAttribute("aria-valuetext", Math.round(value) + "% shown as a chat");
        }

        range.addEventListener("input", function () {
            if (watcher) watcher.disconnect();
            cancelAnimationFrame(frame);
            paint(Number(range.value));
        });

        var end = Number(range.value);
        paint(end);
        if (reduceMotion) return;

        var from = 4;
        var started = 0;
        function step(now) {
            started = started || now;
            var t = Math.min(1, (now - started) / 1900);
            var eased = 1 - Math.pow(1 - t, 4);
            paint(from + (end - from) * eased);
            if (t < 1) frame = requestAnimationFrame(step);
        }
        if (!("IntersectionObserver" in window)) return;
        paint(from);
        // Waits until someone is there to see it.
        watcher = new IntersectionObserver(function (entries) {
            if (!entries[0].isIntersecting) return;
            watcher.disconnect();
            frame = requestAnimationFrame(step);
        }, { threshold: 0.3 });
        watcher.observe(beam);
        // Any touch of the control hands it over at once.
        range.addEventListener("pointerdown", function () { watcher.disconnect(); cancelAnimationFrame(frame); }, { once: true });
    }

    /** A year of made-up days, in the real calendar's markup. */
    function setupCalendar() {
        var grid = document.querySelector("[data-demo-calendar]");
        if (!grid) return;
        var seed = 41;
        function random() {
            seed = (seed * 16807) % 2147483647;
            return seed / 2147483647;
        }
        var html = "";
        for (var month = 0; month < 12; month += 1) {
            html += '<div class="month-days">';
            // Busy summers and quiet springs read more like a friendship than noise does.
            var mood = 0.35 + 0.4 * Math.sin((month / 11) * Math.PI);
            for (var day = 1; day <= new Date(2026, month + 1, 0).getDate(); day += 1) {
                var level = random() < mood ? 1 + Math.floor(random() * random() * 4.6 + mood) : 0;
                html += '<span class="day"' + (level ? ' data-shade="' + Math.min(level, 4) + '"' : "") + "></span>";
            }
            html += "</div>";
        }
        grid.innerHTML = html;
    }

    function setupAnonymize() {
        var button = document.querySelector("[data-demo-anonymize]");
        if (!button) return;
        button.addEventListener("click", function () {
            var on = button.getAttribute("aria-pressed") !== "true";
            button.setAttribute("aria-pressed", String(on));
            document.querySelectorAll("[data-masked]").forEach(function (el) {
                var swap = el.getAttribute("data-masked");
                el.setAttribute("data-masked", el.textContent);
                el.textContent = swap;
            });
        });
    }

    setupBeam();
    setupCalendar();
    setupAnonymize();
})();
