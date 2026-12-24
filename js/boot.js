/**
 * Applies the theme before first paint. Loaded as a small blocking script at
 * the top of <body> on every page; an inline script would need an exception
 * in the Content Security Policy.
 *
 * "chatlume-theme" holds "light" or "dark" once someone picks a side. With
 * nothing stored the page follows the operating system.
 */
(function () {
    "use strict";
    var saved = null;
    try { saved = localStorage.getItem("chatlume-theme"); } catch (e) {}
    var systemLight = typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-color-scheme: light)").matches;
    var light = saved === "light" || (saved !== "dark" && systemLight);
    document.documentElement.setAttribute("data-boot-theme", light ? "light" : "dark");
    document.body.classList.toggle("light-theme", light);
})();
