/**
 * ============================================================================
 * Sample chat
 * ============================================================================
 * "Try a sample chat" builds a small WhatsApp export in the browser and opens
 * it through the normal pipeline, so people can look around before trusting
 * the viewer with their own. It is Dikshita and Paras from the trailer, and
 * everything in it is made up: what they say, the photos (drawn on a canvas)
 * and the voice note (a synthesised hum).
 *
 * Dates are relative to today, so the calendar and "On this day" always have
 * something recent to show. The sample is never saved to Persistent Storage.
 * ============================================================================
 */
import { loadZip } from "../shared/zip.js?v=1.11.0";

/** Whose side of the sample the reader sees. */
export const SAMPLE_OWNER = "Paras";
export const SAMPLE_FILE = "WhatsApp Chat with Dikshita (sample).zip";

const NAMES = { D: "Dikshita", P: SAMPLE_OWNER };

/**
 * One conversation per block: "@days-ago start-time", then "Initial text".
 * A line starting with "|" continues the message above it, "*" is an event.
 */
const SCRIPT = `
@402 21:41
* Messages and calls are end-to-end encrypted. Only people in this chat can read, listen to, or share them.
D are you still awake
P obviously
D the hut by the lake is ours for the 12th
D it has a stove, a kettle and one bench
P one bench?
D it's a good bench
P a good bench is all I ask for
D I'm telling them yes 🙌
@398 12:41
D who's driving
P me, if you do the playlist
D done
P oh no
D *excuse* me
@391 20:02
D Packing list.txt (file attached)
D please actually read it this time
P reading it now
P why does it say "NO KAZOO"
D you know why
@390 09:15
P POLL:
|What time do we leave?
|OPTION: 7:00, beat the traffic (1 vote)
|OPTION: 9:00, like adults (1 vote)
|OPTION: Whenever Paras wakes up (0 votes)
D so it's a draw
P it's a democracy
@388 07:12
P outside
P I'm outside
D it's 7:12
P I broke the tie
D two minutes!!
@388 11:48
D location: https://maps.google.com/?q=46.3637,14.0936
D in case you get lost on the way back from the shop
P I got lost ONCE
@388 20:31
D {{PHOTO1}}
D no filter, it really looked like that
P ok that's my new wallpaper
D I can't believe we nearly stayed home
@387 23:06
P {{PHOTO2}}
P tent test: passed
D did you sleep in it
P the tent passed the test. I didn't
@386 17:55
D still thinking about that lake
D same time next year?
P same time next year
D deal
@365 19:20
D found this in my jacket pocket: one kazoo
P it was never lost
D I KNEW it
P it was resting
D 😂😂
@352 13:05
D do you still have the pancake recipe
P 2 eggs, 200 g flour, 400 ml milk, pinch of salt
|rest it for 20 minutes
|first one is always bad, eat it anyway
D the last line isn't in the recipe
P the last line IS the recipe
@331 21:14
D Missed voice call
D sorry, pocket
P you pocket call me more than you call me
@318 00:01
D happy birthday!!! 🎂🎉
P thank youuu
P you stayed up
D obviously
D birthday dinner at 8? my treat
P you always do this on my birthday 🥹
@301 18:47
D {{VOICE}}
D the song I was trying to remember, please identify
P that could be any song
P or a kettle
D it's from the car!!
P OH. track 6
@280 22:10
D I finished the jigsaw
P ALL of it?
D all 2,000 pieces. I can't stop looking at it
P dinner on Friday, no discussion
D no discussion 🥂
@276 19:03
P table's booked for 7:30, under "Jigsaw Champion"
D you did not
P they asked how to spell it
@262 10:22
D This message was deleted
P what did you delete
D a typo
P it was four lines long
D a long typo
@240 16:40
D have you read anything good lately
P https://en.wikipedia.org/wiki/Kazoo
D I'm leaving this chat
P there are two of us
D then you'll have it all to yourself
P come back
@221 12:15
D نلتقي الساعة السابعة؟
D I'm learning Arabic. that one is "shall we meet at seven?"
P I was about to say yes
D you still can
@198 20:55
P new plan for this year: same lake, earlier start <This message was edited>
D yes
D is there still only one bench
P it's a good bench
@175 09:01
D the 14th or the 21st?
P 21st is better for me
D 21st 👍
P booked!!
@171 21:36
D I made a new list
P does it say no kazoo
D it says "one (1) kazoo, supervised"
P growth
@150 18:12
D train's delayed, start without me
P I'd never
P I already have
D 😐
@133 14:20
P Voice call, 12 min
D good talk. so: I bring the tent and the food, Paras brings himself
P I'm bringing *myself* AND a ~kazoo~ positive attitude
@110 07:58
D it's raining sideways here
P it's sunny here 😎
D I didn't ask
@94 19:44
D reminder that the hut has to be paid for by tomorrow
P paid
D who are you and what have you done with Paras
@72 22:31
P can't sleep. what's the capital of Australia
D Canberra. go to bed
P thank you
@51 13:09
D look what turned up while I was tidying my photos
D {{PHOTO1B}}
P take me back
D seven more weeks!
@38 08:16
D I've started the countdown on the fridge
P how many days
D not telling you, you have to come and look at the fridge
@20 20:40
P weather says sun on Saturday
D don't say it out loud
P sorry
D you've cursed it
@9 18:05
D bags by the door
P I own a bag
D that is not the same thing
@6 21:12
D {{PHOTO3}}
D year two
P same bench!
D same jumper, too
P ❤️
@3 12:30
D already missing the bench
P it's a good bench
D IT'S A GOOD BENCH 😂
@1 19:18
D so. next year?
P I've emailed them about the hut already
P I'll bring the kazoo
`;

const pad = (value) => String(value).padStart(2, "0");

/** A small repeatable random source, so the sample reads the same every time. */
function seeded(seed) {
    let value = seed;
    return () => {
        value = (value * 16807) % 2147483647;
        return value / 2147483647;
    };
}

/** The sample as export lines plus the attachments they mention. */
export function buildSampleText(today = new Date()) {
    const random = seeded(20260210);
    const files = {};
    const lines = [];
    let when = today;
    const attach = (key) => {
        const stamp = `${when.getFullYear()}${pad(when.getMonth() + 1)}${pad(when.getDate())}`;
        const number = pad(Object.keys(files).length + 1).padStart(4, "0");
        const name = key.startsWith("VOICE") ? `PTT-${stamp}-WA${number}.wav` : `IMG-${stamp}-WA${number}.png`;
        files[key] = name;
        return `${name} (file attached)`;
    };

    SCRIPT.trim().split("\n").forEach((line) => {
        if (line.startsWith("@")) {
            const [, daysAgo, hour, minute] = line.match(/^@(\d+) (\d+):(\d+)$/).map(Number);
            when = new Date(today.getFullYear(), today.getMonth(), today.getDate() - daysAgo, hour, minute);
            return;
        }
        if (line.startsWith("|")) {
            lines.push(line.slice(1));
            return;
        }
        const stamp = `${pad(when.getDate())}/${pad(when.getMonth() + 1)}/${when.getFullYear()}, ${pad(when.getHours())}:${pad(when.getMinutes())} - `;
        const text = line.slice(2).replace(/^\{\{(\w+)\}\}$/, (_, key) => attach(key));
        lines.push(line.startsWith("*") ? stamp + text : `${stamp}${NAMES[line[0]]}: ${text}`);
        when = new Date(when.getTime() + Math.floor(random() * 4) * 60000);
    });
    return { text: `${lines.join("\n")}\n`, files };
}

// ── Attachments ─────────────────────────────────────────────────────────────

/** A lake at dusk, or at night with a lit tent. */
function drawLake({ night = false, hue = 20, sun = 0.62 } = {}) {
    const canvas = document.createElement("canvas");
    canvas.width = 960;
    canvas.height = 720;
    const g = canvas.getContext("2d");
    const random = seeded(night ? 7 : 11 + hue);
    const fill = (from, to, stops) => {
        const gradient = g.createLinearGradient(0, from, 0, to);
        stops.forEach((colour, index) => gradient.addColorStop(index / (stops.length - 1), colour));
        g.fillStyle = gradient;
    };
    const horizon = 430;

    fill(0, horizon, night ? ["#070d1f", "#14264a", "#34507a"] : [`hsl(${220 + hue} 45% 32%)`, `hsl(${hue + 330} 60% 60%)`, `hsl(${hue + 18} 95% 74%)`]);
    g.fillRect(0, 0, 960, horizon);
    if (night) {
        for (let i = 0; i < 170; i += 1) {
            g.fillStyle = `rgba(255,255,255,${0.25 + random() * 0.75})`;
            g.beginPath();
            g.arc(random() * 960, random() * 360, random() * 1.7 + 0.3, 0, 7);
            g.fill();
        }
    } else {
        const glow = g.createRadialGradient(960 * sun, 392, 6, 960 * sun, 392, 260);
        glow.addColorStop(0, "rgba(255,247,214,1)");
        glow.addColorStop(0.12, "rgba(255,232,170,0.9)");
        glow.addColorStop(1, "rgba(255,200,120,0)");
        g.fillStyle = glow;
        g.fillRect(0, 0, 960, horizon);
    }

    fill(horizon, 720, night ? ["#2b456c", "#0b1630"] : [`hsl(${hue + 14} 80% 68%)`, `hsl(${225 + hue / 2} 40% 26%)`]);
    g.fillRect(0, horizon, 960, 290);

    const ridge = (base, height, colour, mirror) => {
        const points = Array.from({ length: 17 }, (_, i) => base - height * (0.35 + random() * 0.65) * Math.sin((i / 16) * Math.PI * 0.9 + 0.2));
        [1, mirror].forEach((flip, pass) => {
            g.fillStyle = colour;
            g.globalAlpha = pass ? 0.28 : 1;
            g.beginPath();
            g.moveTo(0, horizon);
            points.forEach((y, i) => g.lineTo(i * 60, horizon - (horizon - y) * flip));
            g.lineTo(960, horizon);
            g.fill();
        });
        g.globalAlpha = 1;
    };
    ridge(horizon, 210, night ? "#18294a" : `hsl(${245 + hue / 2} 26% 40%)`, -0.7);
    ridge(horizon, 120, night ? "#0e1b36" : `hsl(${240 + hue / 2} 30% 27%)`, -0.6);

    for (let i = 0; i < 46; i += 1) {
        const y = horizon + 12 + random() * 260;
        g.fillStyle = `rgba(255,255,255,${0.03 + random() * 0.09})`;
        g.fillRect(random() * 900, y, 30 + random() * 160, 1.5);
    }

    fill(610, 720, night ? ["#0c1a18", "#050b0b"] : ["#2a2a22", "#14140f"]);
    g.beginPath();
    g.moveTo(0, 650);
    g.quadraticCurveTo(260, 600, 560, 648);
    g.quadraticCurveTo(780, 680, 960, 640);
    g.lineTo(960, 720);
    g.lineTo(0, 720);
    g.fill();
    if (night) {
        const light = g.createRadialGradient(300, 610, 8, 300, 610, 190);
        light.addColorStop(0, "rgba(255,196,96,0.55)");
        light.addColorStop(1, "rgba(255,196,96,0)");
        g.fillStyle = light;
        g.fillRect(80, 400, 440, 300);
        fill(520, 650, ["#ffd98a", "#e08a3a"]);
        g.beginPath();
        g.moveTo(300, 520);
        g.lineTo(405, 648);
        g.lineTo(195, 648);
        g.fill();
        g.fillStyle = "#6b3315";
        g.beginPath();
        g.moveTo(300, 556);
        g.lineTo(326, 648);
        g.lineTo(274, 648);
        g.fill();
    }
    return new Promise((resolve) => { canvas.toBlob(resolve, "image/png"); });
}

/** Six seconds of someone humming a tune they half remember, as a WAV. */
function hum() {
    const rate = 8000;
    const notes = [[220, 0.5], [247, 0.35], [262, 0.75], [0, 0.25], [262, 0.35], [247, 0.35], [220, 0.4], [196, 0.8], [0, 0.4], [220, 0.4], [262, 0.35], [294, 0.95], [0, 0.15]];
    const samples = [];
    let phase = 0;
    notes.forEach(([frequency, seconds]) => {
        const length = Math.floor(seconds * rate);
        for (let i = 0; i < length; i += 1) {
            const t = i / length;
            const wobble = 1 + 0.012 * Math.sin((samples.length / rate) * 34);
            phase += (2 * Math.PI * frequency * wobble) / rate;
            const envelope = frequency ? Math.sin(Math.PI * Math.min(1, t * 1.15)) ** 0.6 * (0.55 + 0.45 * Math.sin(frequency)) : 0;
            samples.push(envelope * (0.6 * Math.sin(phase) + 0.22 * Math.sin(2 * phase) + 0.1 * Math.sin(3 * phase)));
        }
    });
    const bytes = new DataView(new ArrayBuffer(44 + samples.length));
    const ascii = (offset, text) => [...text].forEach((letter, i) => bytes.setUint8(offset + i, letter.charCodeAt(0)));
    ascii(0, "RIFF");
    bytes.setUint32(4, 36 + samples.length, true);
    ascii(8, "WAVEfmt ");
    bytes.setUint32(16, 16, true);
    bytes.setUint16(20, 1, true); // PCM
    bytes.setUint16(22, 1, true); // mono
    bytes.setUint32(24, rate, true);
    bytes.setUint32(28, rate, true);
    bytes.setUint16(32, 1, true);
    bytes.setUint16(34, 8, true); // 8-bit
    ascii(36, "data");
    bytes.setUint32(40, samples.length, true);
    samples.forEach((sample, i) => bytes.setUint8(44 + i, Math.round(128 + Math.max(-1, Math.min(1, sample)) * 120)));
    return new Blob([bytes.buffer], { type: "audio/wav" });
}

const PACKING_LIST = `THE LAKE

- warm jumper (it gets cold, you will not believe me, bring it)
- towel
- torch
- cards
- the good coffee
- NO KAZOO
`;

/** The finished export, as a File the viewer can open like any other. */
export async function createSampleExport() {
    const { BlobReader, BlobWriter, TextReader, ZipWriter } = await loadZip();
    const { text, files } = buildSampleText();
    const zip = new ZipWriter(new BlobWriter("application/zip"));
    const lake = await drawLake();
    const attachments = {
        PHOTO1: lake,
        PHOTO1B: lake,
        PHOTO2: await drawLake({ night: true }),
        PHOTO3: await drawLake({ hue: 44, sun: 0.34 }),
        VOICE: hum()
    };
    await zip.add("WhatsApp Chat with Dikshita.txt", new TextReader(text));
    await zip.add("Packing list.txt", new TextReader(PACKING_LIST));
    for (const [key, name] of Object.entries(files)) await zip.add(name, new BlobReader(attachments[key]), { level: 0 });
    return new File([await zip.close()], SAMPLE_FILE, { type: "application/zip" });
}
