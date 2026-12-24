/** The 10 February 2027 surprise and the year after it: the numbers, and that nothing gives them away. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { versioned } from "./versioned.mjs";

const { insideOne, layoutLights, LIGHTS, MESSAGE } = await versioned("../js/anniversary.js");
const { dayOfSecondYear, insideTwo, layoutYear, placeFor, wordsFor } = await versioned("../js/second-year.js");
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("one light for each day, one green one for each month", () => {
    assert.equal(LIGHTS, Math.round((new Date(2027, 1, 10) - new Date(2026, 1, 10)) / 86400000));
    const lights = layoutLights();
    assert.equal(lights.length, LIGHTS);
    assert.equal(lights.filter((light) => light.green).length, 12);
    assert.ok(lights.every((light) => Math.abs(light.x) <= 1.21 && light.y >= -1.11 && light.y <= 1.17));
    assert.equal(lights.filter((light) => insideOne(light.x, light.y)).length, 165);
    assert.deepEqual(layoutLights(), lights, "the same picture every time");
    assert.match(MESSAGE.span, /2026.*2027/);
});

test("the second year has a day for each light", () => {
    assert.equal(dayOfSecondYear(new Date(2027, 1, 10, 23, 59)), 1);
    assert.equal(dayOfSecondYear(new Date(2027, 1, 11)), 2);
    assert.equal(dayOfSecondYear(new Date(2028, 1, 9, 23, 59)), LIGHTS);
    for (let day = 2; day <= LIGHTS; day += 1) {
        assert.equal(dayOfSecondYear(new Date(2027, 1, 9 + day, 0, 5)), day, "clock changes don't skip or repeat a day");
    }
    const lights = layoutYear();
    assert.deepEqual(lights.map((light) => light.day).sort((a, b) => a - b), Array.from({ length: LIGHTS }, (_, index) => index + 1));
    assert.equal(lights.filter((light) => insideTwo(light.x, light.y)).length, 165);
    assert.deepEqual(layoutYear(), lights, "yesterday's lights stay where they were");
});

test("the light moves every day and reaches every sentence", () => {
    [2, 7, 9, 18].forEach((count) => {
        const places = Array.from({ length: LIGHTS }, (_, index) => placeFor(index + 1, count));
        assert.ok(places.every((place, index) => place >= 0 && place < count && place !== places[index - 1]), `${count} places`);
        assert.equal(new Set(places).size, count);
    });
    assert.equal(placeFor(100, 1), 0);
});

test("the words count the lights a visitor found", () => {
    assert.match(wordsFor(2, 1).text, /9 February 2028\. The green one is yours/);
    assert.match(wordsFor(200, 12).text, /The 12 green ones are yours/);
    assert.doesNotMatch(wordsFor(365, 3).text, /One more/);
});

test("nothing mentions or loads it", () => {
    ["index.html", "sponsors.html", "privacy.html", "public/viewer.html", "public/instagram-viewer.html", "public/how-to-use.html", "README.md", "CHANGELOG.md"].forEach((page) => {
        assert.doesNotMatch(read(page), /anniversar|candle|second.year/i, page);
    });
    assert.match(read("js/site.js"), /new Date\(2027, 1, 10\)/);
});
