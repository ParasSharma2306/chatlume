# Changelog

All notable changes to ChatLume. Versions match the `?v=` release token (see `scripts/bump-version.mjs`).

## 1.11.0

A new home page, a rebuilt Analytics drawer, an Instagram viewer that looks like Instagram, and viewers that load their code, fonts and images from ChatLume itself.

### Added
- **Sample chat.** "Try a sample chat" (home page, viewer, or `viewer.html?sample=1`) opens a made-up chat between Paras and Dikshita with photos, a voice note, a poll and a location. It is built in the browser and never stored.
- **Analytics.** Per person: words, media, conversations started (after six quiet hours) and typical reply time. For the chat: busiest hours and weekdays, longest daily streak, "On this day", and a calendar for each year where any day opens in the chat. Every chart has its numbers in a table, works from the keyboard and respects Anonymize.
- **Voice notes** have their real waveform, seeking (drag or arrow keys) and 1×, 1.5× and 2× speeds.
- **Search results as a list**, each with sender, day and the words around the match. Search also ignores accents, and marks matches in names and file names.
- **Markdown export** (`.md`) next to `.html` and `.zip`. HTML exports print cleanly.
- **Calls, polls, locations, edited and deleted messages** are drawn as such in WhatsApp chats; unsent messages, calls and likes as quiet lines in Instagram ones.
- The theme follows the device until you choose one.

### Changed
- **Home page** redesigned: the trailer up front, then a light you drag across a raw export to see it as a chat. The guides, policy and sponsors page share its navigation and footer.
- **Instagram viewer**: joined-up runs of bubbles, avatars, time dividers, exact times on hover or tap, reactions on the bubble's edge.
- The install card waits for a second visit. The Instagram viewer has an install button in its sidebar, as WhatsApp's does.

### Privacy
- The viewers load everything from ChatLume itself: zip.js, html2canvas, fonts, icons and the wallpaper used to come from CDNs, Google Fonts and GitHub. Every page has a Content Security Policy. The viewers' allows ChatLume and its own cookieless visit counter, and no other site.

### Fixed
- WhatsApp: French Android timestamps (`à`), iOS group events shown as a person, `You created group "A: B"`, ZIPs whose largest text file isn't the chat, right-to-left messages, `null` always shown as a missed call, a stray newline on the last message, and month-first guesses for 24-hour exports.
- Instagram: a damaged file is reported instead of read as empty, a single `message_1.json` opens, messages without a timestamp aren't filed under 1970, and switching conversation no longer rebuilds the media index.
- Text and buttons below WCAG AA contrast, sender names in the light theme, and attachment cards in Instagram's sent bubbles.
- Drawers behave as dialogs: focus moves in and back, and what they cover can't be reached.
- A photo that finished decoding after its chat was closed was attached to the next chat.
- `sitemap.xml` and canonical links pointed at addresses that don't exist.

### Tests
- New unit suites for messages, insights, text, icons and pages, and a fourth browser phase. The browser suites now run side by side.

## 1.10.1

Instagram reactions, and a release-token bump: 1.10.0 had been deployed twice, and the service worker serves each `?v=` file cache-first, so a browser that cached the first 1.10.0 kept those modules. 1.10.1 makes every browser fetch this release's files.

### Added
- **Instagram reactions you can open.** Reactions sit in a compact row of pills under the bubble, one per emoji with a count, most-used first. Tapping a pill (or pressing Enter / Space on it) opens a small list of who reacted, with their emoji; Escape, the close button, a tap outside, scrolling or Tab closes it and focus returns to the pill. A message with many different reactions shows five pills and a "+N" pill that lists everyone. Pills are real buttons (`aria-haspopup="dialog"`, `aria-expanded`, a spoken label such as "❤️ 2 reactions: Bob and Zoë"), 28px+ tall, and never selectable text; they don't compete with the gallery's long-press, which only lives in the gallery.
  - **One emoji, one pill:** ❤, ❤️ and ❤︎ (and the same emoji with zero-width or direction marks) group together and show in colour; skin tones, ZWJ families and flags stay distinct.
  - **One reaction per person**, as on Instagram: if an export lists someone twice, their latest reaction counts. A reaction with no actor shows as "Someone".
  - Emoji and names get the same encoding repair as message text; a non-text value in the field is ignored rather than shown as "[object Object]", and an over-long "emoji" is cut to a few characters. Everything is escaped.
  - **Anonymize:** names in the list, pill labels and exports are the same "Person A" placeholders as the rest of the chat; switching the mode closes an open list.
  - **Exports** (.html and .zip) show the same grouped pills, and tapping them (or Enter) reveals who reacted — a `<details>` list that needs no script.
  - WhatsApp: its chat export contains no reactions, so none are shown; App Info now says so.

### Fixed (found while testing the above)
- The who-reacted list was measured while its open animation was running, so it read slightly small and could spill a few pixels past the right edge of the window.
- Reaction pills tucked under the bubble covered its timestamp; they now sit just below it.

### Tests
- Browser suites now live in the repo: `npm run test:e2e` builds synthetic fixtures (`tests/e2e/fixtures/gen.py`; python3 + ffmpeg, output gitignored), serves the checkout on 127.0.0.1 and drives headless Chrome through Anonymize (phase 1), the gallery (phase 2) and reactions (phase 3): touch, mouse and keyboard, both viewers, phone layout, light and dark, injection, both exports and a 50,000-message thread with reactions.
- `tests/reactions.test.mjs`: grouping keys (variation selectors, invisible marks, skin tones, ZWJ, flags, keycaps, NFC, non-strings), display form and length cap, one-per-person with timestamps, missing actors, many kinds, 100,000 reactions, labels, parser repair of emoji and names, and the export (grouping, who reacted, injection, Anonymize).

## 1.10.0

### Added
- **Media, links and docs** in both viewers (chat menu). A panel over the chat with tabs built only from messages already parsed — nothing is re-read from the export:
  - **Media** (photos and videos) in a grid. Tap opens a lightbox with previous / next buttons, ←/→ (Home/End) keys and swipe; Tab stays inside it and focus returns to the tile of the photo last shown.
  - **Links** (WhatsApp) open in a new tab (`rel="noopener noreferrer"`). Instagram has no Links tab: nearly every Instagram link is a shared reel or post, which would bury everything else, so those stay in the chat.
  - **Docs**: documents, contact cards and archives open in the viewer; voice notes and other audio play and pause inline, one at a time, with progress.
  - **Jump to message**: long-press (about 400ms; moving the finger cancels it, so scrolling never triggers it), right-click, or the Menu key / Shift+F10 opens a small menu. It closes the gallery, scrolls the chat to the message, briefly highlights it and moves focus to it.
  - The browser's own text selection, callout, link preview, context menu and drag ghost are suppressed on gallery items; scrolling and pinch-zoom still work.
  - Clear empty states: a WhatsApp `.txt` export explains that it was exported without media ("&lt;Media omitted&gt;") and links to the export guide; missing files are counted ("1 photo or video mentioned in the chat isn't in this export").
  - Accessible: proper `tablist` / `tab` / `tabpanel` roles with arrow-key navigation, the hidden chat is `inert` while the panel is open, Escape and Back close the topmost layer (menu → lightbox → gallery), and focus returns to where it came from.
  - Fast on huge chats: lists render 40–60 items a page and load more as you scroll; thumbnails decode only near the viewport and are released when they scroll far away; every blob URL the gallery uses is pinned while shown and revoked after (checked on 60,000-message WhatsApp and 50,000-message Instagram chats).
  - Respects Anonymize mode and the sender filter, and repaints in place when either changes.
- **Instagram reel and post cards.** A shared reel, post, IGTV video or story now shows as a cover card (kind, owner handle, caption, "Open on Instagram") instead of a bare link. The export contains no thumbnails, and fetching one from Instagram would send the chat's links off the device, so the cover is drawn locally.

### Fixed
- **Instagram voice notes were shown as videos.** They are `.mp4` files listed under `audio_files`; classification used only the extension. The message structure now wins (in the chat, the gallery, the media viewer and the HTML export), and WhatsApp's own audio names (`PTT-…`, `AUD-…`, iOS `…-AUDIO-…`) stay audio even in an `.mp4` / `.3gp` / `.webm` container. `.opus`, `.ogg` and `.m4a` voice notes were already audio and are now covered by tests.
- **Anonymize: a name inside a link broke the link.** Masking the whole message rewrote `https://example.com/u/Alice%20Smith` into `…/u/Person A`, and the link ended at the space. Links now keep their original target untouched; only the visible text is masked (percent-escapes and `_`-joined words are recognised). The Instagram shared-post link that 1.9.0 showed as plain text when masked is a working link again. The HTML export is unchanged: a link whose URL contains a hidden name is still written as text there, so a file meant for sharing never carries it.
- Lightbox opened from the chat now moves focus into the dialog and back out when closed.

### Tests
- `tests/gallery.test.mjs`: voice-note classification (Instagram `audio_files`, WhatsApp `PTT`/`AUD`/iOS names, `.opus`/`.ogg`/`.m4a`/`.mp4`), share-link kinds (with look-alike hosts), the gallery model (tabs, newest-first order, omitted/missing counts, link extraction and de-duplication, malformed input, 60,000 messages under 500ms), and masked links (href byte-identical, visible text masked, RTL names, injection attempts, identical output to the normal linkifier when nothing is masked, linear time on pathological input).

## 1.9.0

### Added
- **Anonymize mode** in both viewers (header menu → *Anonymize names*). Replaces every participant with a consistent placeholder ("Person A", "Person B", …) and masks phone numbers, email addresses and @handles in message text.
  - Covers bubbles, system lines and group events (people added, removed, left, security-code notices), Instagram reaction actors, attachment names, the sender filter, the "You in this chat" select, analytics, Wrapped, saved-chat lists, the Instagram conversation picker, search and both HTML exports (`.html` and `.zip`, including attachment file names inside the ZIP and the download file name).
  - A banner shows while it is on, with a one-tap *Show names*. Switching is instant and fully reversible, with no reload; the choice lasts for the browser session, so a reload (or Persistent Storage reopening the last chat) stays anonymized.
  - Phone-number participants keep their alias wherever their number appears, including `@mentions`; a first or last name two people share becomes `[name]`; a group's name becomes `[group name]`; a participant literally called "Person B" never collides with an alias.
  - Matching is deliberately conservative: full names match in any case, single name parts only as written, so ordinary words ("will", "grace") are left alone. The banner asks you to review before sharing.

### Fixed (found while building and auditing the above)
- Search now matches what is on screen, so in Anonymize mode a hidden name can't be found (or probed for) by searching it, and "Person A" finds Person A's messages.
- An Instagram shared-post link whose URL had to be masked is shown as text instead of a broken link that could carry a name.
- Sender-filter checkboxes and the identity select no longer hold real names in their `value` attributes while anonymized.
- The media viewer, download links and "can't preview" cards use the displayed (masked) attachment name.
- WhatsApp's own generated attachment names (`IMG-20240101-WA0001.jpg`) are never mistaken for phone numbers.

### Tests
- `tests/anonymize.test.mjs`: aliases, collisions, case rules, emails/phones/handles, dates and counters that must not be masked, RTL/emoji names, HTML and regex metacharacters in names, pathological inputs (linear time), group-event name extraction, and end-to-end checks that run the real WhatsApp and Instagram parsers and the real HTML export with Anonymize on and assert no original name, number or email survives.
