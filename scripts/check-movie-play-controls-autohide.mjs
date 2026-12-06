import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../src/views/movie-play/index.vue", import.meta.url), "utf8");

assert.match(source, /const playerControlsVisible = ref\(true\)/, "player controls should have a visible state");
assert.match(source, /function showPlayerControls\(/, "player controls should be shown from activity events");
assert.match(source, /function schedulePlayerControlsHide\(/, "player controls should auto-hide after inactivity");
assert.match(source, /@mousemove="showPlayerControls"/, "player stage should reveal controls on mouse movement");
assert.match(source, /@touchstart="showPlayerControls"/, "player stage should reveal controls on touch");
assert.match(source, /timeline-fullscreen-button/, "timeline should include a fullscreen button");
assert.match(source, /togglePlayerFullscreen/, "fullscreen button should use the existing fullscreen toggle");
