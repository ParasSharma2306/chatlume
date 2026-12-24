/**
 * ============================================================================
 * Sidebar drawers
 * ============================================================================
 * Settings, Analytics and App Info slide over the sidebar. Each behaves as a
 * dialog: focus moves to its close button, everything it covers is inert, and
 * focus goes back to the button that opened it.
 *
 * On a wide screen the chat stays beside the drawer and stays usable, so a
 * settings change can be watched as it happens. On a phone the drawer covers
 * the whole page, so the page behind it is inert as well.
 * ============================================================================
 */
import { $ } from "./dom.js?v=1.11.0";
import { popOverlayState, pushOverlayState } from "./history.js?v=1.11.0";

/** Matches the width at which the sidebar becomes a full-screen overlay. */
const COVERS_PAGE = "(max-width: 800px)";

/**
 * @param {Object}   [options]
 * @param {Function} [options.onOpen]  Called with the drawer's id once it is open.
 */
export function createDrawers({ onOpen } = {}) {
    const drawerOf = (id) => $(`${id}-drawer`);
    const overlayOf = (drawer) => `drawer-${drawer.id.replace(/-drawer$/, "")}`;
    let opener = null;
    let covered = [];

    function describe(drawer) {
        const heading = drawer.querySelector(".drawer-header h2");
        if (heading) {
            heading.id ||= `${drawer.id}-title`;
            drawer.setAttribute("aria-labelledby", heading.id);
        }
        drawer.setAttribute("role", "dialog");
    }

    /** Takes what the open drawer hides out of reach, or gives it back. */
    function cover(drawer) {
        covered.forEach((element) => { element.inert = false; });
        covered = [];
        if (!drawer) return;
        const coversPage = window.matchMedia(COVERS_PAGE).matches;
        covered = [...drawer.parentElement.children].filter((element) => element !== drawer);
        if (coversPage) covered.push(...document.querySelectorAll("main.chat-interface, .app-nav"));
        covered = covered.filter((element) => !element.inert);
        covered.forEach((element) => { element.inert = true; });
        drawer.toggleAttribute("aria-modal", false);
        if (coversPage) drawer.setAttribute("aria-modal", "true");
    }

    function open(id) {
        const drawer = drawerOf(id);
        if (!drawer || drawer.classList.contains("open")) return;
        closeAll();
        opener = document.activeElement;
        describe(drawer);
        drawer.inert = false;
        drawer.classList.add("open");
        cover(drawer);
        pushOverlayState(`drawer-${id}`);
        drawer.querySelector(".drawer-close")?.focus({ preventScroll: true });
        onOpen?.(id);
    }

    function shut(drawer) {
        const hadFocus = drawer.contains(document.activeElement);
        drawer.classList.remove("open");
        cover(null);
        // Off-screen, but still in the tab order unless it says otherwise.
        drawer.inert = true;
        if (hadFocus && opener?.isConnected) opener.focus({ preventScroll: true });
        opener = null;
    }

    function close(id) {
        const drawer = drawerOf(id);
        if (drawer?.classList.contains("open")) shut(drawer);
    }

    /** Closes a drawer from a user gesture, popping the entry open() pushed. */
    function dismiss(id) {
        close(id);
        popOverlayState();
    }

    /** Closes every drawer but the one owning `keepOverlay`; true if any closed. */
    function closeAll(keepOverlay = "") {
        const others = [...document.querySelectorAll(".drawer.open")].filter((drawer) => overlayOf(drawer) !== keepOverlay);
        others.forEach(shut);
        return others.length > 0;
    }

    /** Closed drawers start out of the tab order. Call once at boot. */
    function init() {
        document.querySelectorAll(".drawer:not(.open)").forEach((drawer) => {
            describe(drawer);
            drawer.inert = true;
        });
    }

    return { init, open, close, dismiss, closeAll };
}
