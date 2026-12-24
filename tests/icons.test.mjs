/** Every Phosphor icon a page or module names must be in the shipped subset. */
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const NOT_ICONS = new Set(["ph-bold", "ph-fill", "ph-duotone", "ph-badge-wrap"]);

function files(dir, extension) {
    return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) return ["vendor", "node_modules"].includes(entry.name) || dir === "." ? [] : files(path, extension);
        return entry.name.endsWith(extension) ? [path] : [];
    });
}

test("css/icons.css has every icon in use, in the weight it is used in", () => {
    const css = readFileSync(join(ROOT, "css/icons.css"), "utf8");
    const missing = [];
    for (const path of [...files(".", ".html"), ...files("public", ".html"), ...files("js", ".js")]) {
        const source = readFileSync(join(ROOT, path), "utf8");
        // "ph ph-star" and "ph-fill ph-star": the class attribute's own order.
        for (const [, weight, icon] of source.matchAll(/\b(ph|ph-bold|ph-fill|ph-duotone) (ph-[a-z0-9-]+)/g)) {
            if (!css.includes(`.${weight}.${icon}:before`)) missing.push(`${path}: ${weight} ${icon}`);
        }
        // Names passed around on their own must exist in at least one weight.
        for (const [icon] of source.matchAll(/(?<=["'`])ph-[a-z0-9]+(?:-[a-z0-9]+)*(?=["'`])/g)) {
            if (!NOT_ICONS.has(icon) && !css.includes(`.${icon}:before`)) missing.push(`${path}: ${icon}`);
        }
    }
    assert.deepEqual([...new Set(missing)], [], "run scripts/subset-icons.py");
});
