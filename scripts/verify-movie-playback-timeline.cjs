const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const esbuild = require("esbuild");

const root = path.resolve(__dirname, "..");
const outDir = path.join(root, ".tmp-verify");
const outFile = path.join(outDir, "movie-playbackTimeline.cjs");

fs.mkdirSync(outDir, { recursive: true });
esbuild.buildSync({
    entryPoints: [path.join(root, "src/utils/movie/playbackTimeline.ts")],
    outfile: outFile,
    bundle: true,
    platform: "node",
    format: "cjs",
    logLevel: "silent"
});

const {
    normalizeAbsolutePlaybackTime,
    resolveAbsolutePlaybackStart,
    resolveHlsLoadStart
} = require(outFile);

assert.equal(normalizeAbsolutePlaybackTime(337.039, 6000), 337.039);
assert.equal(normalizeAbsolutePlaybackTime(-1, 6000), 0);
assert.equal(normalizeAbsolutePlaybackTime(6001, 6000), 6000);

assert.equal(
    resolveAbsolutePlaybackStart({
        resumePositionSec: 337.039,
        playbackStartPositionSec: 335.961
    }, 0),
    337.039,
    "The lazy VOD playlist uses movie-absolute time and must ignore legacy run offsets"
);
assert.equal(
    resolveHlsLoadStart(0, 1101.657),
    1101.657,
    "The first play event must not overwrite a prepared absolute start with media time zero"
);
assert.equal(
    resolveHlsLoadStart(65.665, null),
    65.665,
    "A normal pause/resume must continue from the media element's current absolute time"
);

const playerSource = fs.readFileSync(
    path.join(root, "src/views/movie-play/index.vue"),
    "utf8"
);
function sourceSection(startMarker, endMarker) {
    const start = playerSource.indexOf(startMarker);
    const end = playerSource.indexOf(endMarker, start + startMarker.length);
    assert.ok(start >= 0 && end > start, `Missing source section: ${startMarker}`);
    return playerSource.slice(start, end);
}

const pauseHandler = sourceSection(
    "function onVideoPause(): void",
    "function onVideoLoadedMetadata(): void"
);
assert.match(pauseHandler, /hlsInstance\.stopLoad\(\)/);
assert.doesNotMatch(pauseHandler, /\.destroy\(\)|detachMedia|destroyPlayer/);
assert.match(pauseHandler, /clearSubtitleContextPoll\(\)/);

const subtitlePoll = sourceSection(
    "function scheduleSubtitleContextPoll",
    "function updateSubtitleContextForPrepared"
);
assert.match(subtitlePoll, /getMovieSubtitleContextApi\(requestedSessionId\)/);
assert.doesNotMatch(subtitlePoll, /preparePlayback\(/);
assert.match(subtitlePoll, /const requestedSessionId = currentSessionId/);
assert.match(subtitlePoll, /currentSessionId === requestedSessionId/);
assert.match(subtitlePoll, /!isPlaybackPaused\(\)/);
assert.match(subtitlePoll, /const subtitle = await getMovieSubtitleContextApi\(requestedSessionId\);[\s\S]*if \(!canContinuePolling\(\)\)/);

const seekHandler = sourceSection(
    "async function seekMovieTimeline(targetSec: number): Promise<void>",
    "async function handleVariantChange"
);
assert.match(seekHandler, /video\.currentTime = absoluteTargetSec/);
assert.doesNotMatch(seekHandler, /initPlayer\(/);
assert.match(seekHandler, /positionSec: absoluteTargetSec/);
assert.doesNotMatch(seekHandler, /positionSec: Math\.floor/);
const seekStartLoad = seekHandler.indexOf("hlsInstance.startLoad(absoluteTargetSec)");
const seekVideoPlay = seekHandler.indexOf("await video.play()");
assert.ok(
    seekStartLoad >= 0 && seekStartLoad < seekVideoPlay,
    "A running player must restart HLS at the absolute seek target before awaiting video.play()"
);

const variantSwitchHandler = sourceSection(
    "async function switchVariant(nextVariant: MoviePlayVariant): Promise<void>",
    "function initPlayer("
);
const prepareVariantCall = variantSwitchHandler.indexOf("const prepared = await preparePlayback");
assert.ok(prepareVariantCall > 0);
assert.ok(
    variantSwitchHandler.indexOf("clearHeartbeat()") < prepareVariantCall,
    "Quality switching must stop the old-variant heartbeat before backend preparation"
);
assert.ok(
    variantSwitchHandler.indexOf("videoRef.value.pause()") < prepareVariantCall,
    "Quality switching must freeze the absolute movie time while the new variant is prepared"
);
assert.ok(
    variantSwitchHandler.indexOf("hlsInstance.stopLoad()") < prepareVariantCall,
    "Quality switching must stop old-variant segment requests before session activation"
);

const initPlayerHandler = sourceSection(
    "function initPlayer(",
    "function onVideoPlay(): void"
);
assert.match(
    initPlayerHandler,
    /pendingHlsStartPositionSec = safeMovieStartPositionSec/,
    "HLS initialization must retain the prepared absolute start until the first play event"
);

const playHandler = sourceSection(
    "function onVideoPlay(): void",
    "function onVideoPause(): void"
);
assert.match(
    playHandler,
    /resolveHlsLoadStart\(\s*video\.currentTime,\s*pendingHlsStartPositionSec\s*\)/
);

fs.rmSync(outFile, { force: true });
fs.rmSync(outDir, { recursive: true, force: true });
console.log("movie absolute playback timeline verification passed");
