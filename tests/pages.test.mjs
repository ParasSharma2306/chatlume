/** Static pages: search engines get real addresses, and viewers contact nobody but the visit counter. */
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, posix } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(join(ROOT, path), "utf8");
const COUNTER = "https://umami.parassharma.in";
const pages = [...readdirSync(ROOT).filter((name) => name.endsWith(".html")), ...readdirSync(join(ROOT, "public")).filter((name) => name.endsWith(".html")).map((name) => `public/${name}`)];

test("every sitemap address is a file in the repo, and its page says the same", () => {
    const addresses = [...read("sitemap.xml").matchAll(/<loc>https:\/\/chatlume\.app\/([^<]*)<\/loc>/g)].map(([, path]) => path);
    assert.ok(addresses.length >= 9);
    addresses.forEach((path) => {
        const file = path || "index.html";
        assert.ok(existsSync(join(ROOT, file)), `${path} is not a file`);
        assert.equal(read(file).match(/rel="canonical" href="https:\/\/chatlume\.app\/([^"]*)"/)?.[1], path, file);
    });
});

test("local links and assets on every page exist", () => {
    const missing = pages.flatMap((page) => [...read(page).matchAll(/(?:href|src|poster)="([^"#?]+)[^"]*"/g)]
        .map(([, target]) => target)
        .filter((target) => !/^[a-z]+:/i.test(target))
        .map((target) => (target.startsWith("/") ? target.slice(1) : posix.join(posix.dirname(page), target)) || "index.html")
        .filter((target) => !existsSync(join(ROOT, target)))
        .map((target) => `${page} → ${target}`));
    assert.deepEqual(missing, []);
});

test("every page has a content policy, and the viewers' allows only the visit counter", () => {
    pages.forEach((page) => {
        const policy = read(page).match(/http-equiv="Content-Security-Policy" content="([^"]*)"/)?.[1];
        assert.ok(policy, `${page} has no policy`);
        assert.doesNotMatch(policy, /script-src[^;]*'unsafe-(inline|eval)'/, page);
        assert.doesNotMatch(read(page), /\son[a-z]+="/, `${page} has an inline handler`);
    });
    ["public/viewer.html", "public/instagram-viewer.html"].forEach((page) => {
        const policy = read(page).match(/Content-Security-Policy" content="([^"]*)"/)[1];
        assert.deepEqual(policy.match(/https?:[^\s;]+/g), [`${COUNTER}/script.js`, `${COUNTER}/api/send`], page);
        const outside = [...read(page).matchAll(/<(?:script|img|link|video|audio|iframe|source)\b[^>]*(?:src|href)="(https?:[^"]*)"/g)].map(([, url]) => url);
        assert.deepEqual(outside.filter((url) => !url.startsWith("https://chatlume.app/")), [`${COUNTER}/script.js`], page);
    });
});
