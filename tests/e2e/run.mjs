#!/usr/bin/env node
/**
 * Browser suites: headless Chrome against the real viewers, served from this
 * checkout at http://127.0.0.1:8765, with generated fixtures (no real chats).
 *
 *   npm run test:e2e                 # every phase
 *   npm run test:e2e -- phase3       # just one
 *   npm run test:e2e -- --regen      # rebuild the fixtures first
 *
 * Needs Google Chrome (CHROME_PATH to override), python3 and ffmpeg (only to
 * build the fixtures, once). Exits non-zero if any check fails.
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "../..");
const fixtures = join(here, "fixtures", "out");
const args = process.argv.slice(2);
const regen = args.includes("--regen");
const wanted = args.filter((arg) => !arg.startsWith("--"));
const phases = readdirSync(here).filter((name) => /^phase\d+\.mjs$/.test(name)).sort()
    .filter((name) => !wanted.length || wanted.some((w) => name.startsWith(w)));

const generator = join(here, "fixtures", "gen.py");
const stale = !existsSync(join(fixtures, "instagram-test.zip"))
    || statSync(generator).mtimeMs > statSync(join(fixtures, "instagram-test.zip")).mtimeMs;
if (regen || stale) {
    console.log("Building fixtures…");
    const built = spawnSync("python3", ["-I", generator, fixtures], { stdio: "inherit" });
    if (built.status !== 0) process.exit(built.status || 1);
}

const server = spawn("python3", [join(here, "devserver.py"), repo, fixtures, "8765"], { stdio: "ignore" });
const stop = () => { try { server.kill(); } catch {} };
process.on("exit", stop);
for (let i = 0; i < 50; i++) {
    try { await fetch("http://127.0.0.1:8765/public/viewer.html"); break; } catch { await new Promise((r) => setTimeout(r, 100)); }
}

// Each phase drives its own Chrome (own port and profile), so they run side by
// side; a phase's output is printed in one piece when it ends.
// The longest suites are split where nothing is shared.
const PARTS = { "phase2.mjs": ["wa", "wa-huge", "ig"], "phase4.mjs": ["site", "day", "year"] };
const runs = phases.flatMap((phase) => (PARTS[phase] || [""]).map((part) => ({ phase, part })));
const statuses = await Promise.all(runs.map(({ phase, part }, index) => new Promise((done) => {
    const started = Date.now();
    const run = spawn(process.execPath, [join(here, phase)], { cwd: here, env: { ...process.env, CDP_PORT: String(9333 + index), E2E_PART: part } });
    let output = "";
    run.stdout.on("data", (chunk) => { output += chunk; });
    run.stderr.on("data", (chunk) => { output += chunk; });
    run.on("close", (code) => {
        console.log(`\n── ${phase} ${part} (${Math.round((Date.now() - started) / 1000)} s) ──\n${output.trimEnd()}`);
        done(code);
    });
})));
const failed = statuses.filter((code) => code !== 0).length;
stop();
console.log(failed ? `\n${failed} suite(s) failed` : `\nAll ${runs.length} suite(s) passed`);
process.exit(failed ? 1 : 0);
