import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../src/views/movie-play/index.vue", import.meta.url), "utf8");

assert.equal(
    source.includes("nofullscreen"),
    false,
    "movie player should not disable the browser fullscreen control"
);
