/**
 * Shared chrome for the static (non-app) pages: theme sync, scroll reveals
 * and back-to-top. The viewer pages have their own copies of
 * the theme logic, so this only owns the pages that previously had none.
 */
(function () {
    "use strict";

    var THEME_KEY = "chatlume-theme";
    var reduceMotion = typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    var lightQuery = typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-color-scheme: light)") : null;

    function systemTheme() {
        return lightQuery && lightQuery.matches ? "light" : "dark";
    }

    function savedTheme() {
        try {
            var saved = localStorage.getItem(THEME_KEY);
            return saved === "light" || saved === "dark" ? saved : "";
        } catch (e) {
            return "";
        }
    }

    /** An explicit choice wins; otherwise follow the system. */
    function readTheme() {
        return savedTheme() || systemTheme();
    }

    function paintTheme(theme) {
        document.body.classList.toggle("light-theme", theme === "light");
        var meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.setAttribute("content", theme === "light" ? "#ffffff" : "#0b141a");
        document.querySelectorAll("[data-theme-toggle] i").forEach(function (icon) {
            icon.className = theme === "light" ? "ph ph-sun-dim" : "ph ph-moon-stars";
        });
        document.querySelectorAll("[data-theme-toggle]").forEach(function (btn) {
            btn.setAttribute("aria-label", theme === "light" ? "Switch to dark theme" : "Switch to light theme");
        });
    }

    function setupTheme() {
        // The viewer pages own their own theme wiring (and their own
        // theme-color values); this only drives the marketing/content chrome.
        if (!document.querySelector("[data-theme-toggle]")) return;

        var shown = readTheme();
        paintTheme(shown);
        if (lightQuery && lightQuery.addEventListener) {
            lightQuery.addEventListener("change", function () {
                if (savedTheme()) return;
                shown = systemTheme();
                paintTheme(shown);
            });
        }
        document.querySelectorAll("[data-theme-toggle]").forEach(function (btn) {
            btn.addEventListener("click", function () {
                shown = shown === "light" ? "dark" : "light";
                try {
                    // Back to what the system uses: go back to following it.
                    if (shown === systemTheme()) localStorage.removeItem(THEME_KEY);
                    else localStorage.setItem(THEME_KEY, shown);
                } catch (e) {}
                paintTheme(shown);
            });
        });
    }

    /** Reveal elements as they scroll in; falls back to "always visible". */
    function setupReveals() {
        var targets = document.querySelectorAll(".cl-reveal");
        if (!targets.length) return;

        if (reduceMotion || typeof IntersectionObserver === "undefined") {
            targets.forEach(function (el) { el.classList.add("cl-revealed"); });
            return;
        }

        var observer = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (!entry.isIntersecting) return;
                entry.target.classList.add("cl-revealed");
                observer.unobserve(entry.target);
            });
        }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });

        targets.forEach(function (el, i) {
            // Stagger siblings that didn't declare their own delay.
            if (!el.style.getPropertyValue("--cl-delay")) {
                var group = el.parentElement;
                var index = group ? Array.prototype.indexOf.call(group.children, el) : i;
                el.style.setProperty("--cl-delay", Math.min(index, 5) * 70 + "ms");
            }
            observer.observe(el);
        });
    }

    function setupToTop() {
        var btn = document.querySelector("[data-to-top]");
        if (!btn) return;

        var ticking = false;
        function sync() {
            btn.classList.toggle("show", window.scrollY > 520);
            ticking = false;
        }
        window.addEventListener("scroll", function () {
            if (ticking) return;
            ticking = true;
            window.requestAnimationFrame(sync);
        }, { passive: true });
        sync();

        btn.addEventListener("click", function () {
            window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
        });
    }

    /** Give touch and pen input a short, consistent point of contact. */
    function setupTapFeedback() {
        var targets = "button:not(:disabled), a[href], [role='button'], [role='option'], .setting-row, .chat-item, .sender-filter-item, .emoji-item";
        document.addEventListener("pointerdown", function (event) {
            if ((event.pointerType !== "touch" && event.pointerType !== "pen") ||
                (typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) ||
                event.button !== 0) return;

            var target = event.target.closest(targets);
            if (!target || target.getAttribute("aria-disabled") === "true" || target.closest("audio, video")) return;

            var ripple = document.createElement("span");
            ripple.className = "tap-ripple";
            ripple.setAttribute("aria-hidden", "true");
            ripple.style.left = event.clientX + "px";
            ripple.style.top = event.clientY + "px";
            document.body.appendChild(ripple);
            ripple.addEventListener("animationend", function () { ripple.remove(); }, { once: true });
        }, { passive: true });
    }

    /** The trailer plays while it is on screen, unless motion is unwelcome. */
    function setupHeroVideo() {
        var video = document.querySelector("[data-hero-video]");
        if (!video) return;
        if (reduceMotion) {
            video.autoplay = false;
            video.pause();
            return;
        }
        if (!("IntersectionObserver" in window)) return;
        var stoppedByViewer = false;
        var ours = false;

        video.muted = true;
        video.addEventListener("pause", function () {
            if (!ours) stoppedByViewer = true;
            ours = false;
        });
        video.addEventListener("play", function () { stoppedByViewer = false; });
        new IntersectionObserver(function (entries) {
            if (entries[0].isIntersecting) {
                if (!stoppedByViewer) video.play().catch(function () {});
            } else if (!video.paused) {
                ours = true;
                video.pause();
            }
        }, { threshold: 0.25 }).observe(video);
    }

    function setupYear() {
        document.querySelectorAll("[data-year]").forEach(function (el) {
            el.textContent = String(new Date().getFullYear());
        });
    }

    /** Marks the nav link matching the current page. */
    function setupActiveNav() {
        var here = window.location.pathname.replace(/\/index\.html$/, "/").replace(/\/+$/, "/") || "/";
        document.querySelectorAll(".landing-nav .nav-links a[href]").forEach(function (a) {
            var target = a.getAttribute("href");
            if (!target || target.charAt(0) === "#") return;
            var resolved = new URL(target, window.location.href).pathname
                .replace(/\/index\.html$/, "/").replace(/\/+$/, "/") || "/";
            if (resolved === here) a.setAttribute("aria-current", "page");
        });
    }

    /**
     * Registers the service worker. Installability needs a SW with a fetch
     * handler in scope — without this the landing page never fires
     * `beforeinstallprompt`, so the install prompt below could never appear.
     */
    function setupServiceWorker() {
        if (!("serviceWorker" in navigator)) return;
        if (location.protocol !== "https:" && location.hostname !== "localhost") return;
        var depth = location.pathname.replace(/\/[^/]*$/, "").split("/").filter(Boolean).length;
        var path = new Array(depth + 1).join("../") + "sw.js";
        navigator.serviceWorker.register(path)
            .then(watchForUpdates)
            .catch(function () { /* offline support is optional */ });
    }

    /**
     * Release handling. A new service worker installs in the background and
     * then waits; the page offers a reload rather than letting the worker take
     * over underneath an open viewer (which could pair this page's modules
     * with the next release's files). If another tab already triggered the
     * switch, this page is offered the same reload so it never silently keeps
     * running on a module graph the cache no longer serves.
     */
    function watchForUpdates(registration) {
        var hadController = Boolean(navigator.serviceWorker.controller);
        var reloading = false;

        function reloadNow() {
            if (reloading) return;
            reloading = true;
            location.reload();
        }

        function activate(worker) {
            if (worker && worker.state === "installed") {
                worker.postMessage({ type: "SKIP_WAITING" });
                // controllerchange normally lands within a few ms; if it doesn't
                // (worker gone, message lost) still honour the user's click.
                setTimeout(reloadNow, 3000);
            } else {
                reloadNow();
            }
        }

        function trackInstalling(worker) {
            if (!worker) return;
            worker.addEventListener("statechange", function () {
                if (worker.state === "installed" && navigator.serviceWorker.controller) {
                    showUpdatePrompt(function () { activate(worker); });
                }
            });
        }

        if (registration.waiting && hadController) {
            showUpdatePrompt(function () { activate(registration.waiting); });
        }
        trackInstalling(registration.installing);
        registration.addEventListener("updatefound", function () {
            trackInstalling(registration.installing);
        });

        navigator.serviceWorker.addEventListener("controllerchange", function () {
            // First install: the worker claims the page, nothing to reload.
            if (!hadController) { hadController = true; return; }
            if (reloading) return;
            var prompt = document.querySelector(".update-prompt");
            if (prompt && prompt.dataset.activating === "1") {
                reloadNow();
                return;
            }
            showUpdatePrompt(reloadNow);
        });

        function showUpdatePrompt(onReload) {
            if (document.querySelector(".update-prompt")) return;

            var card = document.createElement("div");
            card.className = "install-prompt update-prompt";
            card.setAttribute("role", "status");
            card.innerHTML =
                '<img src="' + logoPath() + '" alt="" class="install-prompt-icon">' +
                '<div class="install-prompt-text">' +
                    "<strong>ChatLume was updated</strong>" +
                    "<span>Reload to use the latest version.</span>" +
                "</div>" +
                '<div class="install-prompt-actions">' +
                    '<button type="button" class="install-prompt-no">Later</button>' +
                    '<button type="button" class="install-prompt-yes">Reload</button>' +
                "</div>";
            document.body.appendChild(card);
            requestAnimationFrame(function () { card.classList.add("show"); });

            card.querySelector(".install-prompt-no").addEventListener("click", function () {
                card.classList.remove("show");
                setTimeout(function () { card.remove(); }, 300);
            });
            card.querySelector(".install-prompt-yes").addEventListener("click", function () {
                card.dataset.activating = "1";
                card.querySelector(".install-prompt-yes").disabled = true;
                onReload();
            });
        }
    }

    function logoPath() {
        return location.pathname.indexOf("/public/") !== -1
            ? "../assets/logo-192.png"
            : "assets/logo-192.png";
    }

    var DISMISS_KEY = "chatlume-install-dismissed";
    var VISITED_KEY = "chatlume-visited";

    /** Whether this browser was here on an earlier day; notes today if not. */
    function isReturning() {
        try {
            var today = new Date().toDateString();
            var first = localStorage.getItem(VISITED_KEY);
            if (!first) localStorage.setItem(VISITED_KEY, today);
            return Boolean(first) && first !== today;
        } catch (e) {
            return false;
        }
    }

    /** Dismissible "Install ChatLume" card, shown only when the browser offers it. */
    function setupInstallPrompt() {
        var deferred = null;

        try {
            if (localStorage.getItem(DISMISS_KEY)) return;
        } catch (e) {}

        // Someone on a first visit hasn't seen what they would be installing.
        var returning = isReturning();

        // Already running as an installed app — nothing to offer.
        if (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) return;
        if (navigator.standalone) return;

        // The viewer pages carry their own install button in the sidebar and
        // wire up the same event. Showing this card there meant two competing
        // offers for one prompt, and whichever was tapped second silently
        // failed because the prompt had already been consumed.
        if (document.getElementById("install-pwa")) return;

        window.addEventListener("beforeinstallprompt", function (event) {
            // Chrome's mini-infobar is replaced by our own card.
            event.preventDefault();
            deferred = event;
            if (returning) show();
        });

        window.addEventListener("appinstalled", function () {
            try { localStorage.setItem(DISMISS_KEY, "1"); } catch (e) {}
            var el = document.querySelector(".install-prompt");
            if (el) el.remove();
        });

        function show() {
            if (document.querySelector(".install-prompt")) return;

            var card = document.createElement("div");
            card.className = "install-prompt";
            card.setAttribute("role", "dialog");
            card.setAttribute("aria-label", "Install ChatLume");
            card.innerHTML =
                '<img src="' + iconPath() + '" alt="" class="install-prompt-icon">' +
                '<div class="install-prompt-text">' +
                    "<strong>Install ChatLume</strong>" +
                    "<span>Open your chats offline, straight from your home screen.</span>" +
                "</div>" +
                '<div class="install-prompt-actions">' +
                    '<button type="button" class="install-prompt-no">Not now</button>' +
                    '<button type="button" class="install-prompt-yes">Install</button>' +
                "</div>";
            document.body.appendChild(card);
            requestAnimationFrame(function () { card.classList.add("show"); });

            card.querySelector(".install-prompt-no").addEventListener("click", function () {
                dismiss(card, true);
            });
            card.querySelector(".install-prompt-yes").addEventListener("click", function () {
                if (!deferred) return dismiss(card, true);
                deferred.prompt();
                deferred.userChoice.then(function (choice) {
                    // A dismissed prompt can be re-offered later; an accepted one can't.
                    dismiss(card, choice && choice.outcome === "accepted");
                    deferred = null;
                });
            });
        }

        function dismiss(card, remember) {
            card.classList.remove("show");
            setTimeout(function () { card.remove(); }, 300);
            if (!remember) return;
            try { localStorage.setItem(DISMISS_KEY, "1"); } catch (e) {}
        }

        function iconPath() {
            return location.pathname.indexOf("/public/") !== -1
                ? "../assets/logo-192.png"
                : "assets/logo-192.png";
        }
    }

    /**
     * 10 February 2027 and the year after it, by the visitor's own clock. Before
     * and after, this is a date comparison and nothing else is fetched. A page
     * left open the night before gets a timer. On localhost, ?candle shows the
     * day itself and ?light=200 the 200th day of the year that follows.
     */
    function setupAnniversary() {
        if (!document.querySelector(".landing-nav")) return;
        var opens = new Date(2027, 1, 10).getTime();
        var closes = new Date(2027, 1, 11).getTime();
        var yearEnds = new Date(2028, 1, 10).getTime();
        var now = Date.now();
        var local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
        var preview = local && /[?&]candle\b/.test(location.search);
        var light = local && location.search.match(/[?&]light(?:=(\d+))?(?:&|$)/);

        function begin() {
            if (!preview && Date.now() >= closes) return;
            import("./anniversary.js?v=1.11.0").then(function (anniversary) {
                return anniversary.celebrate({ home: document.body.classList.contains("home") });
            }).catch(function (error) { console.warn(error); });
        }

        if (light || (!preview && now >= closes && now < yearEnds)) {
            import("./second-year.js?v=1.11.0").then(function (year) {
                return year.hideLight(light && light[1] ? Number(light[1]) : undefined);
            }).catch(function (error) { console.warn(error); });
        } else if (preview || (now >= opens && now < closes)) begin();
        else if (now < opens && opens - now < 86400000) setTimeout(begin, opens - now + 50);
    }

    function init() {
        setupTheme();
        setupReveals();
        setupToTop();
        setupTapFeedback();
        setupHeroVideo();
        setupYear();
        setupActiveNav();
        setupServiceWorker();
        setupInstallPrompt();
        setupAnniversary();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }
})();
