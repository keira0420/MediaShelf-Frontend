import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../src/views/movie-play/index.vue", import.meta.url), "utf8");
const start = source.indexOf("function handleVideoClick");
assert.notEqual(start, -1, "handleVideoClick should exist");

const braceStart = source.indexOf("{", start);
let depth = 0;
let body = "";
for (let index = braceStart; index < source.length; index += 1) {
    const char = source[index];
    if (char === "{") {
        depth += 1;
    } else if (char === "}") {
        depth -= 1;
        if (depth === 0) {
            body = source.slice(braceStart + 1, index);
            break;
        }
    }
}

assert.match(
    source.slice(start, braceStart),
    /handleVideoClick\s*\(\s*event\s*:\s*MouseEvent\s*\)/,
    "handleVideoClick should receive the click event"
);
assert.match(body, /event\.preventDefault\(\)/, "single click should prevent the native video click toggle");
assert.match(body, /event\.stopPropagation\(\)/, "single click should not bubble into surrounding handlers");
