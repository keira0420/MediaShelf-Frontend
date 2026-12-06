import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../src/views/movie-play/index.vue", import.meta.url), "utf8");

assert.match(source, /const playerLoading = computed\(/, "player loading overlay should be computed from playback wait states");
assert.match(source, /:show="playerLoading"/, "n-spin should cover the player based on playback loading state");
assert.match(source, /seekingTimeline\.value = true/, "seeking should enter loading state");
assert.match(source, /resumingStoppedPlayback = true/, "resume after pause should enter loading state");
assert.match(source, /switchingVariant = true/, "variant switching should enter loading state");
assert.match(source, /player-spin :deep\(\.n-spin\)/, "spin indicator should overlay the player surface");
