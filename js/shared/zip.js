/**
 * ============================================================================
 * zip.js loader
 * ============================================================================
 * Loads the ZIP library on demand: it is the largest script in the app and a
 * plain .txt chat never needs it. The library is bundled in js/vendor/ and
 * precached by the service worker, so it comes from the same origin as the
 * page and works offline.
 * ============================================================================
 */
let zipPromise = null;

export function loadZip() {
    if (!zipPromise) {
        zipPromise = import("../vendor/zip.js?v=1.11.0")
            .then((api) => {
                api.configure({ useDecompressionStream: typeof DecompressionStream !== "undefined" });
                return api;
            })
            .catch((error) => {
                zipPromise = null; // allow a retry once the network is back
                console.error(error);
                throw new Error("The ZIP reader couldn't be loaded. Check your connection and try again.");
            });
    }
    return zipPromise;
}
