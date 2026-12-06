const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const esbuild = require("esbuild");
const { parse } = require("@vue/compiler-sfc");

const root = path.resolve(__dirname, "..");
const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "media-center-player-controls-"));
const outFile = path.join(outDir, "playerControls.cjs");

process.on("exit", () => {
    fs.rmSync(outDir, { recursive: true, force: true });
});

esbuild.buildSync({
    entryPoints: [path.join(root, "src/utils/playerControls.ts")],
    outfile: outFile,
    bundle: true,
    platform: "node",
    format: "cjs",
    logLevel: "silent"
});

const {
    PLAYBACK_RATE_OPTIONS,
    normalizePlayerVolume,
    resolveMutedVolume,
    resolvePlayerPlaybackRate
} = require(outFile);

assert.deepEqual(
    PLAYBACK_RATE_OPTIONS.map(option => option.value),
    [0.5, 0.75, 1, 1.5, 2]
);
assert.equal(normalizePlayerVolume(-1), 0);
assert.equal(normalizePlayerVolume(2), 1);
assert.equal(normalizePlayerVolume(Number.NaN), 1);
assert.equal(resolveMutedVolume(0.72, 0), 0.72);
assert.equal(resolveMutedVolume(0.72, 0.4), 0.4);
assert.equal(resolveMutedVolume(0, 0.4), 0.4);
assert.equal(resolvePlayerPlaybackRate(3), 1);

for (const relativePath of ["src/views/series-play/index.vue", "src/views/movie-play/index.vue"]) {
    const playerPath = path.join(root, relativePath);
    const source = fs.readFileSync(playerPath, "utf8");
    const parsed = parse(source, { filename: playerPath });
    assert.ok(parsed.descriptor.template, `${relativePath} must have a template`);
    assert.match(source, /class="timeline-volume-control"/);
    assert.match(source, /@input\.stop="handlePlayerVolumeInput"/);
    assert.match(source, /:options="PLAYBACK_RATE_OPTIONS"/);
    assert.match(source, /@update:value="handlePlayerPlaybackRateUpdate"/);
    assert.match(parsed.descriptor.scriptSetup?.content || "", /video\.playbackRate = playerPlaybackRate\.value/);
}

console.log("Player control utility checks passed.");
