/**
 * ============================================================================
 * Voice notes
 * ============================================================================
 * The player inside a bubble: play / pause, a waveform you can click, drag or
 * step through with the arrow keys, elapsed time and playback speed.
 *
 * The message list is virtualised and re-renders as you scroll, so sound can't
 * live in the row. One Audio object per page plays the current note; rows are
 * just views of it, painted by media id whenever they appear.
 *
 * The waveform is real. When a note scrolls into view its blob is decoded
 * locally (Web Audio) into 48 loudness bars, cached on the media record.
 * ============================================================================
 */
import { $, escapeAttribute } from "./dom.js?v=1.11.0";

export const BARS = 48;
const SPEEDS = [1, 1.5, 2];
/** Above this, decoding costs more memory than a waveform is worth. */
const MAX_DECODE_BYTES = 3 * 1024 * 1024;
/** Told to every player on the page when one starts, so only one is heard. */
export const AUDIO_START_EVENT = "chatlume:audio-start";

/** "1:05", or "–:––" while unknown. */
export function clock(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return "–:––";
    const whole = Math.floor(seconds);
    const hours = Math.floor(whole / 3600);
    const minutes = Math.floor((whole % 3600) / 60);
    const rest = String(whole % 60).padStart(2, "0");
    return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${minutes}:${rest}`;
}

/**
 * Loudness of `samples` in `bars` equal slices, scaled so the loudest is 1.
 * A quiet recording still shows its shape; silence stays flat.
 */
export function peaksOf(samples, bars = BARS) {
    const size = samples.length / bars;
    const levels = Array.from({ length: bars }, (_, bar) => {
        const from = Math.floor(bar * size);
        const to = Math.max(from + 1, Math.floor((bar + 1) * size));
        let sum = 0;
        for (let i = from; i < to && i < samples.length; i += 1) sum += samples[i] * samples[i];
        return Math.sqrt(sum / (to - from));
    });
    const loudest = Math.max(...levels);
    return levels.map((level) => (loudest > 0.0005 ? level / loudest : 0));
}

const barHeight = (level) => Math.round(14 + level * 86);

/** Markup for one note. `media` is its record; a decoded one paints at once. */
export function renderVoiceNote(item, { media, name = "Voice note" } = {}) {
    const voice = media?.voice;
    const bars = Array.from({ length: BARS }, (_, bar) => `<span style="height:${barHeight(voice?.peaks?.[bar] ?? 0)}%"></span>`).join("");
    return `
        <div class="voice-note" data-voice="${escapeAttribute(item.id)}"${voice ? "" : ` data-lazy-media="${escapeAttribute(item.id)}"`}>
            <button type="button" class="voice-play" aria-label="Play voice note" title="${escapeAttribute(name)}"><i class="ph-fill ph-play" aria-hidden="true"></i></button>
            <div class="voice-wave" role="slider" tabindex="0" aria-label="Position in voice note" aria-valuemin="0" aria-valuemax="${Math.round(voice?.duration || 0)}" aria-valuenow="0" aria-valuetext="${clock(0)} of ${clock(voice?.duration)}">${bars}</div>
            <span class="voice-time">${clock(voice?.duration)}</span>
            <button type="button" class="voice-speed" aria-label="Playback speed" hidden>1×</button>
        </div>`;
}

// One decode at a time: a chat can bring a dozen notes into view at once.
let decodeQueue = Promise.resolve();

async function decode(url) {
    const Context = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!Context) return null;
    const bytes = await (await fetch(url)).arrayBuffer();
    if (bytes.byteLength > MAX_DECODE_BYTES) return null;
    // 8 kHz is plenty for 48 bars and keeps the decoded copy small.
    const buffer = await new Context(1, 1, 8000).decodeAudioData(bytes);
    return { duration: buffer.duration, peaks: peaksOf(buffer.getChannelData(0)) };
}

/** Length only, for files the decoder can't or shouldn't take. Rejects if unplayable. */
function probe(url) {
    return new Promise((resolve, reject) => {
        const audio = new Audio();
        audio.preload = "metadata";
        audio.onloadedmetadata = () => resolve({ duration: audio.duration, peaks: null });
        audio.onerror = () => reject(new Error("This browser can't play this voice note"));
        audio.src = url;
    });
}

/**
 * @param {Object}   options
 * @param {string}   options.listId     The message list the rows live in.
 * @param {Object}   options.state      Viewer state; `playingVoiceId` keeps the
 *                                      current note's blob URL from being released.
 * @param {Function} options.getMedia   id → media record.
 * @param {Function} options.ensureUrl  media → Promise<blob URL>.
 * @param {Function} options.release    Called with a note's media once its audio isn't needed.
 * @param {Function} [options.notify]   (message, tone) for playback errors.
 */
export function createVoicePlayer({ listId, state, getMedia, ensureUrl, release, notify }) {
    let audio = { currentTime: 0, duration: 0, paused: true, ended: false, readyState: 0, pause() {} };
    let speed = 1;
    let dragging = null;

    const rowOf = (id) => [...($(listId)?.querySelectorAll(".voice-note") || [])].find((row) => row.dataset.voice === id);
    const lengthOf = (id) => getMedia(id)?.voice?.duration || (id === state.playingVoiceId ? audio.duration : 0) || 0;

    /** Paints one row from the media record and, if it's current, the player. */
    function paint(row) {
        if (!row) return;
        const id = row.dataset.voice;
        const current = id === state.playingVoiceId;
        const voice = getMedia(id)?.voice;
        const duration = lengthOf(id);
        const position = current ? audio.currentTime : 0;
        const playing = current && !audio.paused && !audio.ended;
        const played = duration ? (position / duration) * BARS : 0;
        const wave = row.querySelector(".voice-wave");
        [...wave.children].forEach((bar, index) => {
            bar.classList.toggle("is-played", index < played);
            if (voice?.peaks) bar.style.height = `${barHeight(voice.peaks[index])}%`;
        });
        wave.setAttribute("aria-valuemax", String(Math.round(duration)));
        wave.setAttribute("aria-valuenow", String(Math.round(position)));
        wave.setAttribute("aria-valuetext", `${clock(position)} of ${clock(duration || NaN)}`);
        row.querySelector(".voice-play i").className = `ph-fill ${playing ? "ph-pause" : "ph-play"}`;
        row.querySelector(".voice-play").setAttribute("aria-label", playing ? "Pause voice note" : "Play voice note");
        row.querySelector(".voice-time").textContent = clock(current && position > 0 ? position : duration || NaN);
        const speedButton = row.querySelector(".voice-speed");
        speedButton.hidden = !current;
        speedButton.textContent = `${speed}×`;
        speedButton.setAttribute("aria-label", `Playback speed ${speed}×`);
    }

    const paintCurrent = () => paint(rowOf(state.playingVoiceId));

    /** The page's one Audio element, made the first time a note is needed. */
    function ensureAudio() {
        if (audio instanceof Audio) return;
        audio = new Audio();
        ["play", "pause", "timeupdate", "loadedmetadata", "seeked"].forEach((type) => audio.addEventListener(type, paintCurrent));
        audio.addEventListener("ended", () => {
            audio.currentTime = 0;
            paintCurrent();
        });
        document.addEventListener(AUDIO_START_EVENT, (event) => {
            if (event.detail !== audio) audio.pause();
        });
    }

    /** Makes `id` the current note, loaded and at the start. */
    async function select(id) {
        if (id === state.playingVoiceId) return true;
        const media = getMedia(id);
        if (!media) return false;
        const previous = state.playingVoiceId;
        ensureAudio();
        audio.pause();
        state.playingVoiceId = id;
        paint(rowOf(previous));
        if (previous) release(getMedia(previous));
        const url = await ensureUrl(media);
        if (state.playingVoiceId !== id) return false; // another note was tapped meanwhile
        audio.src = url;
        audio.playbackRate = speed;
        return true;
    }

    async function toggle(id) {
        try {
            if (id === state.playingVoiceId && !audio.paused) {
                audio.pause();
                return;
            }
            if (!(await select(id))) return;
            document.dispatchEvent(new CustomEvent(AUDIO_START_EVENT, { detail: audio }));
            await audio.play();
        } catch (error) {
            if (error?.name === "AbortError") return; // paused or replaced while starting
            console.error(error);
            notify?.("This voice note can't be played in this browser", "error");
        }
    }

    async function seek(id, seconds) {
        try {
            if (!(await select(id))) return;
        } catch (error) {
            console.error(error);
            return;
        }
        const to = Math.max(0, Math.min(seconds, lengthOf(id) || 0));
        if (audio.readyState >= 1) audio.currentTime = to;
        else audio.addEventListener("loadedmetadata", () => { audio.currentTime = to; }, { once: true });
        paintCurrent();
    }

    const seekToPointer = (row, clientX) => {
        const box = row.querySelector(".voice-wave").getBoundingClientRect();
        const share = Math.max(0, Math.min(1, (clientX - box.left) / box.width));
        return seek(row.dataset.voice, share * lengthOf(row.dataset.voice));
    };

    /** Wires the list once; rows come and go beneath it. */
    function bind() {
        const list = $(listId);
        if (!list) return;
        list.addEventListener("click", (event) => {
            const row = event.target.closest(".voice-note");
            if (!row) return;
            if (event.target.closest(".voice-play")) toggle(row.dataset.voice);
            if (event.target.closest(".voice-speed")) {
                speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
                audio.playbackRate = speed;
                paintCurrent();
            }
        });
        list.addEventListener("pointerdown", (event) => {
            const wave = event.target.closest(".voice-wave");
            if (!wave || event.button !== 0) return;
            dragging = wave.closest(".voice-note");
            wave.setPointerCapture?.(event.pointerId);
            seekToPointer(dragging, event.clientX);
        });
        list.addEventListener("pointermove", (event) => {
            if (dragging) seekToPointer(dragging, event.clientX);
        });
        ["pointerup", "pointercancel"].forEach((type) => list.addEventListener(type, () => { dragging = null; }));
        list.addEventListener("keydown", (event) => {
            const wave = event.target.closest?.(".voice-wave");
            if (!wave) return;
            const id = wave.closest(".voice-note").dataset.voice;
            const now = id === state.playingVoiceId ? audio.currentTime : 0;
            const to = { ArrowLeft: now - 5, ArrowDown: now - 5, ArrowRight: now + 5, ArrowUp: now + 5, Home: 0, End: lengthOf(id) }[event.key];
            if (to !== undefined) {
                event.preventDefault();
                seek(id, to);
            } else if (event.key === " " || event.key === "Enter") {
                event.preventDefault();
                toggle(id);
            }
        });
    }

    /**
     * Fills in a row's length and waveform once its blob is ready. Called by
     * the lazy loader; rejects when the browser can't play the file at all.
     */
    function hydrate(row, media, url) {
        const job = decodeQueue.then(async () => {
            media.voice ||= (await decode(url).catch(() => null)) || (await probe(url));
            // Drawn. The audio itself is only needed again when it is played.
            if (media.id !== state.playingVoiceId) release(media);
        });
        decodeQueue = job.catch(() => {});
        return job.then(() => paint(row.isConnected ? row : rowOf(media.id)));
    }

    /** Repaints after a re-render, which starts every row from "not playing". */
    function sync() {
        if (state.playingVoiceId) paintCurrent();
    }

    /** Stops and forgets the current note (its chat was closed). */
    function reset() {
        audio.pause();
        if (state.playingVoiceId) audio.removeAttribute("src");
        state.playingVoiceId = "";
        dragging = null;
    }

    return { bind, hydrate, sync, reset };
}
