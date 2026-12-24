# Browser tests

`npm run test:e2e` drives headless Chrome over the real viewers (served from
this checkout on 127.0.0.1:8765) using **generated** fixtures only — every
name, number, photo and voice note is synthetic.

- `fixtures/gen.py` builds the WhatsApp `.txt`/`.zip` and Instagram `.zip`
  exports into `fixtures/out/` (gitignored; needs python3 and ffmpeg). They
  are rebuilt automatically when `gen.py` changes, or with `--regen`.
- `devserver.py` serves the repo plus `/__fixtures__/` from the same origin.
- `cdp.mjs` is a dependency-free Chrome DevTools Protocol harness (set
  `CHROME_PATH` if Chrome isn't at the macOS default).
- `phase1.mjs` Anonymize · `phase2.mjs` media gallery · `phase3.mjs` Instagram reactions ·
  `phase4.mjs` home page, sample chat, search list and anything tied to a date.

`run.mjs` runs the phases side by side, the long ones in parts (`E2E_PART`),
each in its own Chrome on its own port, and prints each part's output when it
ends. Run one phase alone if a timing check fails on a busy machine.

Screenshots and exported files land in `out/` (gitignored).
