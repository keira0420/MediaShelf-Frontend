import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../src/views/movie-play/index.vue", import.meta.url), "utf8");

function getFunctionBody(name) {
    const start = source.indexOf(`async function ${name}`);
    assert.notEqual(start, -1, `${name} should exist`);
    const braceStart = source.indexOf("{", start);
    let depth = 0;
    for (let index = braceStart; index < source.length; index += 1) {
        const char = source[index];
        if (char === "{") {
            depth += 1;
        } else if (char === "}") {
            depth -= 1;
            if (depth === 0) {
                return source.slice(braceStart + 1, index);
            }
        }
    }
    throw new Error(`${name} body was not parsed`);
}

for (const functionName of ["switchVariant", "bootstrapPlayback"]) {
    const body = getFunctionBody(functionName);
    const initIndex = body.indexOf("initPlayer(");
    const subtitleIndex = body.indexOf("updateSubtitleContextForPrepared(");
    assert.notEqual(initIndex, -1, `${functionName} should initialize the player`);
    assert.notEqual(subtitleIndex, -1, `${functionName} should load subtitle context`);
    assert.ok(
        initIndex < subtitleIndex,
        `${functionName} must initialize the player before loading ASS subtitles so destroyPlayer() cannot cancel the initial subtitle load`
    );
}
