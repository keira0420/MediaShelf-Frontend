const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const esbuild = require("esbuild");
const { parse } = require("@vue/compiler-sfc");
const ts = require("typescript");

const root = path.resolve(__dirname, "..");
const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "media-center-series-playback-"));
process.on("exit", () => {
    fs.rmSync(outDir, { recursive: true, force: true });
});
const outFile = path.join(outDir, "series-playbackTimeline.cjs");
const operationStateOutFile = path.join(outDir, "series-playbackOperationState.cjs");

fs.mkdirSync(outDir, { recursive: true });
esbuild.buildSync({
    entryPoints: [path.join(root, "src/utils/series/playbackTimeline.ts")],
    outfile: outFile,
    bundle: true,
    platform: "node",
    format: "cjs",
    logLevel: "silent"
});
esbuild.buildSync({
    entryPoints: [path.join(root, "src/utils/series/playbackOperationState.ts")],
    outfile: operationStateOutFile,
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
const {
    createPlaybackOperationState,
    runGuardedPlaybackOperation
} = require(operationStateOutFile);

assert.equal(normalizeAbsolutePlaybackTime(337.039, 6000), 337.039);
assert.equal(normalizeAbsolutePlaybackTime(-1, 6000), 0);
assert.equal(normalizeAbsolutePlaybackTime(6001, 6000), 6000);

assert.equal(
    resolveAbsolutePlaybackStart({
        resumePositionSec: 337.039,
        playbackStartPositionSec: 335.961
    }, 0),
    337.039,
    "The lazy VOD playlist uses series-absolute time and must ignore legacy run offsets"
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

const playerPath = path.join(root, "src/views/series-play/index.vue");
const playerSource = fs.readFileSync(playerPath, "utf8");
assert.doesNotMatch(
    playerSource,
    /\/source\/raw|sourceAudioRef|initNativeSourcePlayer|sourceNativeMode/,
    "Series SOURCE must use the same single fMP4 HLS player path as Movie"
);
const parsedPlayer = parse(playerSource, { filename: playerPath });
assert.ok(parsedPlayer.descriptor.scriptSetup, "Series player must have a <script setup> block");

const virtualScriptPath = `${playerPath}.ts`;
const normalizedVirtualScriptPath = path.resolve(virtualScriptPath).toLowerCase();
const scriptSetupSource = parsedPlayer.descriptor.scriptSetup.content;
const compilerOptions = {
    target: ts.ScriptTarget.ES2020,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    noEmit: true,
    skipLibCheck: true
};
const compilerHost = ts.createCompilerHost(compilerOptions);
const defaultFileExists = compilerHost.fileExists.bind(compilerHost);
const defaultReadFile = compilerHost.readFile.bind(compilerHost);
const defaultGetSourceFile = compilerHost.getSourceFile.bind(compilerHost);
const isVirtualScript = fileName => path.resolve(fileName).toLowerCase() === normalizedVirtualScriptPath;
compilerHost.fileExists = fileName => isVirtualScript(fileName) || defaultFileExists(fileName);
compilerHost.readFile = fileName => isVirtualScript(fileName)
    ? scriptSetupSource
    : defaultReadFile(fileName);
compilerHost.getSourceFile = (fileName, languageVersion, onError, shouldCreateNewSourceFile) => (
    isVirtualScript(fileName)
        ? ts.createSourceFile(fileName, scriptSetupSource, languageVersion, true, ts.ScriptKind.TS)
        : defaultGetSourceFile(fileName, languageVersion, onError, shouldCreateNewSourceFile)
);
const playerProgram = ts.createProgram([virtualScriptPath], compilerOptions, compilerHost);
const playerScriptSourceFile = playerProgram.getSourceFile(virtualScriptPath);
assert.ok(playerScriptSourceFile, "TypeScript must load the extracted <script setup> source");
const missingNameDiagnostics = playerProgram
    .getSemanticDiagnostics(playerScriptSourceFile)
    .filter(diagnostic => diagnostic.code === 2304)
    .map(diagnostic => ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"));
assert.deepEqual(
    missingNameDiagnostics,
    [],
    `Series player <script setup> contains unresolved names:\n${missingNameDiagnostics.join("\n")}`
);
assert.match(playerSource, /const playbackOperationState = createPlaybackOperationState\(/);
assert.match(playerSource, /playbackOperationState\.begin\(episodeId\)/);
assert.match(playerSource, /playbackOperationState\.commit\(/);
assert.match(playerSource, /runGuardedPlaybackOperation\(/);
assert.match(playerSource, /seriesEpisodeFileId: operationToken\.episodeId/);
assert.doesNotMatch(playerSource, /bootToken|lastPausedHeartbeatAt/);
assert.doesNotMatch(playerSource, /seriesDurationSec\.value = Math\.floor/);
function sourceSection(startMarker, endMarker) {
    const start = playerSource.indexOf(startMarker);
    const end = playerSource.indexOf(endMarker, start + startMarker.length);
    assert.ok(start >= 0 && end > start, `Missing source section: ${startMarker}`);
    return playerSource.slice(start, end);
}

const fullscreenRequestHandler = sourceSection(
    "async function requestStageFullscreen(): Promise<void>",
    "async function togglePlayerFullscreen(): Promise<void>"
);
assert.doesNotMatch(
    fullscreenRequestHandler,
    /nextIntent/,
    "Fullscreen failures must not reference playback intent state"
);

const playbackToggleHandler = sourceSection(
    "async function toggleVideoPlayback(): Promise<void>",
    "function handleVideoClick(event: MouseEvent): void"
);
assert.match(
    playbackToggleHandler,
    /const previousIntent = playbackOperationState\.getPlaybackIntent\(\)/
);
assert.match(
    playbackToggleHandler,
    /const intentVersion = playbackOperationState\.setPlaybackIntent\(nextIntent\);/,
    "A media play request must capture the version of the intent it sets"
);
assert.match(
    playbackToggleHandler,
    /catch \(error\) \{[\s\S]*if \(playbackOperationState\.restorePlaybackIntentIfCurrent\(\s*intentVersion,\s*previousIntent\s*\)\) \{\s*playerPaused\.value = previousIntent === "paused";/,
    "A rejected media play request must update paused state only after restoring its current intent"
);
const toggleStartLoad = playbackToggleHandler.indexOf("hlsInstance.startLoad(loadStartPositionSec)");
const toggleVideoPlay = playbackToggleHandler.indexOf("await video.play()");
assert.ok(
    toggleStartLoad >= 0 && toggleStartLoad < toggleVideoPlay,
    "Resume after a paused out-of-buffer seek must restart HLS before awaiting video.play()"
);
assert.doesNotMatch(
    playbackToggleHandler.slice(toggleStartLoad, toggleVideoPlay),
    /pendingHlsStartPositionSec\s*=\s*null/,
    "A paused quality switch must keep its prepared absolute start for the native play event to consume"
);

const pauseHandler = sourceSection(
    "function onVideoPause(): void",
    "function onVideoLoadedMetadata(): void"
);
assert.match(pauseHandler, /hlsInstance\.stopLoad\(\)/);
assert.doesNotMatch(pauseHandler, /\.destroy\(\)|detachMedia|destroyPlayer/);
assert.match(pauseHandler, /clearSubtitleContextPoll\(\)/);
assert.match(
    pauseHandler,
    /clearHeartbeat\(\);[\s\S]*schedulePausedHeartbeat\(\)/,
    "Every user pause must stop the periodic heartbeat before scheduling its one-shot heartbeat"
);

const subtitlePoll = sourceSection(
    "function scheduleSubtitleContextPoll",
    "function updateSubtitleContextForPrepared"
);
assert.match(subtitlePoll, /getSeriesSubtitleContextApi\(requestedSessionId\)/);
assert.doesNotMatch(subtitlePoll, /preparePlayback\(/);
assert.match(subtitlePoll, /const requestedSessionId = currentSessionId/);
assert.match(subtitlePoll, /currentSessionId === requestedSessionId/);
assert.match(subtitlePoll, /!isPlaybackPaused\(\)/);
assert.match(subtitlePoll, /const subtitle = await getSeriesSubtitleContextApi\(requestedSessionId\);[\s\S]*if \(!canContinuePolling\(\)\)/);

const seekHandler = sourceSection(
    "async function seekSeriesTimeline(targetSec: number): Promise<void>",
    "async function handleVariantChange"
);
assert.match(seekHandler, /video\.currentTime = absoluteTargetSec/);
assert.match(
    seekHandler,
    /video\.currentTime = absoluteTargetSec;[\s\S]*pausedSeriesTimeSec = absoluteTargetSec;/,
    "A paused seek heartbeat must report the new absolute fractional target"
);
assert.doesNotMatch(seekHandler, /initPlayer\(/);
assert.match(seekHandler, /positionSec: absoluteTargetSec/);
assert.doesNotMatch(seekHandler, /positionSec: Math\.floor/);
assert.ok(
    seekHandler.indexOf("const prepared = await preparePlaybackUntilReady") < seekHandler.indexOf("video.currentTime = absoluteTargetSec"),
    "The target range must be prepared before the existing media element seeks"
);
assert.match(
    seekHandler,
    /prepared\.status !== "READY"[\s\S]*!commitPreparedPlayback\(operationToken, prepared\)[\s\S]*return;/,
    "FAILED or PREPARE_SUPERSEDED preparation must not activate a stale seek result"
);
assert.match(
    seekHandler,
    /if \(finalShouldResume\) \{\s*startHeartbeat\(heartbeatIntervalSec\);\s*\}/,
    "A seek must only restart the periodic heartbeat when playback resumes"
);
const seekStartLoad = seekHandler.indexOf("hlsInstance.startLoad(absoluteTargetSec)");
const seekVideoPlay = seekHandler.indexOf("await video.play()");
assert.ok(
    seekStartLoad >= 0 && seekStartLoad < seekVideoPlay,
    "A running player must restart HLS at the absolute seek target before awaiting video.play()"
);

const variantSwitchHandler = sourceSection(
    "async function switchVariant(nextVariant: SeriesPlayVariant): Promise<void>",
    "function initPlayer("
);
const videoPlayHandler = sourceSection(
    "function onVideoPlay(): void",
    "function onVideoPause(): void"
);
assert.doesNotMatch(
    videoPlayHandler,
    /getPlaybackIntent\(\) === "paused"[\s\S]*video\.pause\(\)/,
    "The play event must not immediately pause the media from stale Series-only intent state"
);
assert.match(
    variantSwitchHandler,
    /const shouldResume = !isPlaybackPaused\(\);/,
    "A quality switch must snapshot the real media state exactly like Movie"
);
const prepareVariantCall = variantSwitchHandler.indexOf("const prepared = await preparePlaybackUntilReady");
assert.ok(prepareVariantCall > 0);
assert.ok(
    variantSwitchHandler.indexOf("clearHeartbeat()") < prepareVariantCall,
    "Quality switching must stop the old-variant heartbeat before backend preparation"
);
assert.ok(
    variantSwitchHandler.indexOf("if (shouldResume)") < prepareVariantCall
    && variantSwitchHandler.indexOf("video.pause()") < prepareVariantCall,
    "Quality switching must freeze the absolute series time while the new variant is prepared"
);
assert.ok(
    variantSwitchHandler.indexOf("hlsInstance.stopLoad()") < prepareVariantCall,
    "Quality switching must stop old-variant segment requests before session activation"
);
assert.match(
    variantSwitchHandler,
    /prepared\.status !== "READY"[\s\S]*!commitPreparedPlayback\(operationToken, prepared\)[\s\S]*return;/,
    "FAILED or PREPARE_SUPERSEDED preparation must not initialize a stale variant URL"
);
assert.match(
    variantSwitchHandler,
    /if \(shouldResume\) \{\s*startHeartbeat\(heartbeatIntervalSec\);\s*\}/,
    "A quality switch must not restart the periodic heartbeat while paused"
);
assert.match(
    variantSwitchHandler,
    /if \(shouldResume\) \{[\s\S]*hlsInstance\.startLoad/,
    "Rollback HLS loading must be scoped to the running-playback branch"
);
assert.ok(
    variantSwitchHandler.lastIndexOf("if (shouldResume)") < variantSwitchHandler.lastIndexOf("hlsInstance.startLoad"),
    "A FAILED, PREPARE_SUPERSEDED, or exceptional rollback must not restart media loading while paused"
);
assert.doesNotMatch(
    variantSwitchHandler,
    /initPlayer\(nextUrl,\s*startSec,\s*shouldResume\);[\s\S]*?videoRef\.value\.play\(\)/,
    "A quality switch must not race initPlayer's manifest-driven play with a second eager play request"
);

const initPlayerHandler = sourceSection(
    "function initPlayer(",
    "function onVideoPlay(): void"
);
assert.match(
    initPlayerHandler,
    /pendingHlsStartPositionSec = safeSeriesStartPositionSec/,
    "HLS initialization must retain the prepared absolute start until the first play event"
);
assert.match(
    initPlayerHandler,
    /pausedSeriesTimeSec = autoplay \? null : safeSeriesStartPositionSec/,
    "A paused quality switch must preserve its exact absolute heartbeat position"
);
assert.match(
    initPlayerHandler,
    /if \(autoplay\) \{\s*hls\.startLoad\(safeSeriesStartPositionSec\);/,
    "A rebuilt paused player must retain MediaSource without starting segment loads"
);
assert.match(
    initPlayerHandler,
    /Hls\.Events\.MANIFEST_PARSED[\s\S]*hlsManifestReady = true;[\s\S]*hls\.startLoad\(safeSeriesStartPositionSec\);/,
    "The absolute start must not be consumed before the HLS manifest is ready"
);
assert.match(
    initPlayerHandler,
    /catch \(error\) \{[\s\S]*pendingHlsStartPositionSec = safeSeriesStartPositionSec;[\s\S]*playbackOperationState\.setPlaybackIntent\("paused"\);/,
    "A rejected autoplay attempt must preserve the absolute resume point and synchronize the paused intent"
);
const playHandler = sourceSection(
    "function onVideoPlay(): void",
    "function onVideoPause(): void"
);
assert.match(
    playHandler,
    /resolveHlsLoadStart\(\s*video\.currentTime,\s*pendingHlsStartPositionSec\s*\)/
);
assert.ok(
    playHandler.indexOf("if (!hlsManifestReady)") < playHandler.indexOf("resolveHlsLoadStart"),
    "An eager play event must leave the pending absolute start untouched until the manifest is ready"
);

assert.doesNotMatch(playerSource, /playbackTimelineOffsetSec|shiftAssSubtitleTimeline/);
assert.match(
    playerSource,
    /if \(video\?\.paused && pausedSeriesTimeSec !== null\) \{\s*return pausedSeriesTimeSec;/,
    "A rebuilt paused player must expose its preserved absolute position before media metadata arrives"
);

const heartbeatHandler = sourceSection(
    "async function sendHeartbeat(forcePaused: boolean): Promise<void>",
    "function handlePlayerError(): void"
);
assert.doesNotMatch(heartbeatHandler, /Math\.floor/);

const prepareHandler = sourceSection(
    "async function preparePlayback(operationToken: PlaybackOperationToken",
    "function commitPreparedPlayback("
);
assert.doesNotMatch(
    prepareHandler,
    /currentSessionId\s*=|heartbeatIntervalSec\s*=|seriesDurationSec\.value\s*=/,
    "Preparation must not mutate global playback state before a guarded READY commit"
);

const fatalHlsHandler = sourceSection(
    "function handleFatalHlsError(): void",
    "async function preparePlayback("
);
assert.ok(fatalHlsHandler.indexOf("clearHeartbeat()") < fatalHlsHandler.indexOf("playbackOperationState.invalidate()"));
assert.ok(fatalHlsHandler.indexOf("clearSubtitleContextPoll()") < fatalHlsHandler.indexOf("playbackOperationState.invalidate()"));
assert.ok(fatalHlsHandler.indexOf("playbackOperationState.invalidate()") < fatalHlsHandler.indexOf("destroyPlayer()"));

const bootstrapHandler = sourceSection(
    "async function bootstrapPlayback(): Promise<void>",
    "watch("
);
assert.ok(
    bootstrapHandler.indexOf('prepared.status !== "READY"') < bootstrapHandler.indexOf("initPlayer("),
    "FAILED or PREPARE_SUPERSEDED bootstrap results must not initialize their stale URL"
);
const invalidRouteCleanup = sourceSection(
    "function cleanupInvalidEpisodeRoute(): void",
    "watch("
);
assert.match(invalidRouteCleanup, /playbackOperationState\.invalidate\(\)/);
assert.match(invalidRouteCleanup, /clearHeartbeat\(\)/);
assert.match(invalidRouteCleanup, /destroyPlayer\(\)/);

function createDeferred() {
    let resolve;
    let reject;
    const promise = new Promise((resolvePromise, rejectPromise) => {
        resolve = resolvePromise;
        reject = rejectPromise;
    });
    return { promise, resolve, reject };
}

async function verifyOperationState() {
    for (const operationName of ["route", "seek", "switch"]) {
        const state = createPlaybackOperationState();
        const staleToken = state.begin(101);
        const deferred = createDeferred();
        let committedValue = "";
        const staleCompletion = deferred.promise.then(() => state.commit(
            staleToken,
            101,
            () => {
                committedValue = operationName;
            }
        ));

        state.begin(202);
        deferred.resolve();

        assert.equal(await staleCompletion, false, `${operationName} stale response must not commit`);
        assert.equal(committedValue, "", `${operationName} stale response must not mutate player state`);
    }

    const episodeBindingState = createPlaybackOperationState();
    const episodeBoundToken = episodeBindingState.begin(301);
    assert.equal(
        episodeBindingState.commit(episodeBoundToken, 302, () => {}),
        false,
        "An operation token must be bound to its captured seriesEpisodeFileId"
    );

    const invalidatedState = createPlaybackOperationState();
    const invalidatedToken = invalidatedState.begin(401);
    invalidatedState.invalidate();
    assert.equal(
        invalidatedState.commit(invalidatedToken, 401, () => {}),
        false,
        "Explicit invalidation must reject an outstanding response"
    );

    const intentState = createPlaybackOperationState();
    intentState.setPlaybackIntent("playing");
    const intentDeferred = createDeferred();
    const resolvedIntent = intentDeferred.promise.then(() => intentState.getPlaybackIntent());
    intentState.setPlaybackIntent("paused");
    intentDeferred.resolve();
    assert.equal(
        await resolvedIntent,
        "paused",
        "Operation completion must use the latest user playback intent"
    );

    const staleIntentRollbackState = createPlaybackOperationState();
    staleIntentRollbackState.setPlaybackIntent("paused");
    const staleRollbackPreviousIntent = staleIntentRollbackState.getPlaybackIntent();
    const staleRollbackVersion = staleIntentRollbackState.setPlaybackIntent("playing");
    const stalePlayDeferred = createDeferred();
    const staleRollbackResult = stalePlayDeferred.promise.catch(() => (
        staleIntentRollbackState.restorePlaybackIntentIfCurrent(
            staleRollbackVersion,
            staleRollbackPreviousIntent
        )
    ));
    staleIntentRollbackState.setPlaybackIntent("paused");
    staleIntentRollbackState.setPlaybackIntent("playing");
    stalePlayDeferred.reject(new Error("stale play rejected"));
    assert.equal(
        await staleRollbackResult,
        false,
        "A rejected stale play request must not roll back a newer user intent"
    );
    assert.equal(
        staleIntentRollbackState.getPlaybackIntent(),
        "playing",
        "The latest user intent must win after an older play request rejects"
    );

    const currentIntentRollbackState = createPlaybackOperationState();
    currentIntentRollbackState.setPlaybackIntent("paused");
    const currentRollbackPreviousIntent = currentIntentRollbackState.getPlaybackIntent();
    const currentRollbackVersion = currentIntentRollbackState.setPlaybackIntent("playing");
    const currentPlayDeferred = createDeferred();
    const currentRollbackResult = currentPlayDeferred.promise.catch(() => (
        currentIntentRollbackState.restorePlaybackIntentIfCurrent(
            currentRollbackVersion,
            currentRollbackPreviousIntent
        )
    ));
    currentPlayDeferred.reject(new Error("current play rejected"));
    assert.equal(
        await currentRollbackResult,
        true,
        "A rejected current play request must restore its previous intent"
    );
    assert.equal(
        currentIntentRollbackState.getPlaybackIntent(),
        "paused",
        "A rejected current play request must restore the paused intent"
    );

    const pauseState = createPlaybackOperationState({ pausedHeartbeatThrottleMs: 1000 });
    pauseState.setPlaybackIntent("paused");
    assert.equal(pauseState.shouldSchedulePausedHeartbeat(1000), true);
    assert.equal(pauseState.shouldSchedulePausedHeartbeat(1500), false);
    pauseState.setPlaybackIntent("playing");
    pauseState.setPlaybackIntent("paused");
    assert.equal(
        pauseState.shouldSchedulePausedHeartbeat(1600),
        true,
        "Resume must reset pause-heartbeat throttling before a rapid repause"
    );

    let guardedFlag = false;
    await assert.rejects(
        runGuardedPlaybackOperation(
            active => {
                guardedFlag = active;
            },
            async () => {
                throw new Error("guarded failure");
            }
        ),
        /guarded failure/
    );
    assert.equal(guardedFlag, false, "A guarded operation must reset its flag after an exception");
}

verifyOperationState()
    .then(() => {
        fs.rmSync(outFile, { force: true });
        fs.rmSync(operationStateOutFile, { force: true });
        fs.rmSync(outDir, { recursive: true, force: true });
        console.log("series absolute playback timeline verification passed");
    })
    .catch(error => {
        fs.rmSync(outDir, { recursive: true, force: true });
        console.error(error);
        process.exitCode = 1;
    });
