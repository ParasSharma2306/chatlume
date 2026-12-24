#!/usr/bin/env node
/**
 * Stamps a release version everywhere it has to agree.
 *
 *   node scripts/bump-version.mjs 1.6.1
 *   node scripts/bump-version.mjs --list     # the files it would touch
 *
 * Every locally served script, module and stylesheet URL carries a `?v=` token
 * (in HTML, in `import` specifiers, in the storage worker URL and in the
 * service worker's precache list). The token is the cache key: a page from
 * release N can only ever load release N's modules, so an update can never mix
 * a new script.js with an old storage.js. That only holds if the token is the
 * same everywhere, which is what this script — and
 * tests/release-version.test.mjs — guarantee.
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const version = process.argv[2];

const listOnly = version === "--list";

if (!listOnly && !/^\d+\.\d+\.\d+$/.test(version || "")) {
    console.error("Usage: node scripts/bump-version.mjs <major.minor.patch>");
    process.exit(1);
}

/** Every file under `dir` with one of `extensions`, relative to the repo root. */
function listFiles(dir, extensions) {
    return readdirSync(resolve(root, dir), { withFileTypes: true }).flatMap((entry) => {
        const path = dir === "." ? entry.name : `${dir}/${entry.name}`;
        if (entry.isDirectory()) return dir === "." || path === "js/vendor" ? [] : listFiles(path, extensions);
        return extensions.some((extension) => entry.name.endsWith(extension)) ? [path] : [];
    });
}

/**
 * Files that can carry the asset token or a human-readable version. Found by
 * walking the tree, so a new page or module can't be forgotten.
 */
export const VERSIONED_FILES = [
    ...listFiles(".", [".html"]),
    ...listFiles("public", [".html"]),
    ...listFiles("css", [".css"]),
    ...listFiles("js", [".js"]),
    "sw.js",
    "package.json",
    "README.md"
];

if (listOnly) {
    console.log(VERSIONED_FILES.join("\n"));
    process.exit(0);
}

const REPLACEMENTS = [
    // Asset token on local JS/CSS/font URLs and module specifiers.
    [/(\.(?:js|css|woff2))\?v=\d+\.\d+\.\d+/g, `$1?v=${version}`],
    // Human-readable version strings.
    [/const APP_VERSION = "\d+\.\d+\.\d+"/, `const APP_VERSION = "${version}"`],
    [/const IG_APP_VERSION = "\d+\.\d+\.\d+"/, `const IG_APP_VERSION = "${version}"`],
    [/const CACHE_NAME = 'chatlume-v\d+\.\d+\.\d+'/, `const CACHE_NAME = 'chatlume-v${version}'`],
    [/data-app-version>v\d+\.\d+\.\d+</g, `data-app-version>v${version}<`],
    [/Version \d+\.\d+\.\d+ &nbsp;/g, `Version ${version} &nbsp;`],
    [/ChatLume HTML Export \(v\d+\.\d+\.\d+\)/, `ChatLume HTML Export (v${version})`],
    [/badge\/version-v\d+\.\d+\.\d+-/, `badge/version-v${version}-`],
    [/"version": "\d+\.\d+\.\d+"/, `"version": "${version}"`]
];

let touched = 0;
for (const relative of VERSIONED_FILES) {
    const path = resolve(root, relative);
    const before = readFileSync(path, "utf8");
    let after = before;
    for (const [pattern, replacement] of REPLACEMENTS) {
        after = after.replace(pattern, replacement);
    }
    if (after !== before) {
        writeFileSync(path, after);
        touched += 1;
        console.log(`updated ${relative}`);
    }
}
console.log(`${touched} file(s) now at v${version}`);
