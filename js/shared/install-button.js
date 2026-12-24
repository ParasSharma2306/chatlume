/**
 * The viewers' "Install app" button (#install-pwa), shown once the browser
 * offers a prompt. The static pages use the card in site.js instead, which
 * steps aside wherever this button exists: one event allows one prompt.
 */
import { $ } from "./dom.js?v=1.11.0";

export function setupInstallButton() {
    const button = $("install-pwa");
    if (!button) return;
    let offer = null;

    window.addEventListener("beforeinstallprompt", (event) => {
        event.preventDefault();
        offer = event;
        button.hidden = false;
    });
    window.addEventListener("appinstalled", () => { button.hidden = true; });
    button.addEventListener("click", async () => {
        button.hidden = true; // an offer can only be used once
        try {
            offer?.prompt();
            await offer?.userChoice;
        } catch (error) {
            console.warn("The install prompt couldn't be shown:", error);
        } finally {
            offer = null;
        }
    });
}
