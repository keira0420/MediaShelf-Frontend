<script setup lang="ts">
import { Icon } from "@iconify/vue";
import Hls from "hls.js";
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute } from "vue-router";
import {
    getSeriesSubtitleContextApi,
    heartbeatSeriesPlaybackApi,
    prepareSeriesPlaybackApi
} from "@/apis";
import {
    normalizeAbsolutePlaybackTime,
    resolveAbsolutePlaybackStart,
    resolveHlsLoadStart
} from "@/utils/series/playbackTimeline";
import {
    createPlaybackOperationState,
    runGuardedPlaybackOperation
} from "@/utils/series/playbackOperationState";
import {
    PLAYBACK_RATE_OPTIONS,
    normalizePlayerVolume,
    resolveMutedVolume,
    resolvePlayerPlaybackRate
} from "@/utils/playerControls";
import type { PlaybackOperationToken } from "@/utils/series/playbackOperationState";
import type {
    SeriesPlayVariant,
    SeriesPlaybackPrepareResponse,
    SeriesPlaybackSubtitleTrack
} from "@/interface";
import { useThemeStore } from "@/store";

declare const window: Window & {
    $message?: {
        info?: (message: string) => void;
        warning?: (message: string) => void;
        error?: (message: string) => void;
    };
};

const CONTENT_PADDING_VERTICAL = 32;
const SOURCE_SLOW_HINT_CODE = "SOURCE_SLOW_CAN_SWITCH_1080P";
const SUBTITLE_UNSUPPORTED_HINT_CODE = "SUBTITLE_UNSUPPORTED_TEXT_TRACK_REQUIRED";
const PLAYBACK_PREPARE_POLL_INTERVAL_MS = 500;
const PLAYBACK_PREPARE_MAX_WAIT_MS = 15000;
const PLAY_VARIANTS: SeriesPlayVariant[] = ["SOURCE", "HIGH_1080P", "LOW_1080P"];
const VARIANT_TEXT_MAP: Record<SeriesPlayVariant, string> = {
    SOURCE: "原画",
    HIGH_1080P: "1080P 高码率",
    LOW_1080P: "1080P 低码率"
};

const theme = useThemeStore();
const route = useRoute();
const playbackOperationState = createPlaybackOperationState({
    pausedHeartbeatThrottleMs: 1000
});

const loading = ref(false);
const pageHeight = computed(() => `calc(100vh - ${theme.tab.height + theme.header.height + CONTENT_PADDING_VERTICAL}px)`);
const subtitlePrimaryText = ref("");
const subtitleSecondaryText = ref("");
const subtitleVisible = computed(() => Boolean(subtitlePrimaryText.value || subtitleSecondaryText.value));
const playerStageRef = ref<HTMLElement | null>(null);
const assSubtitleContainerRef = ref<HTMLElement | null>(null);
const assSubtitleActive = ref(false);
const selectedVariant = ref<SeriesPlayVariant>("SOURCE");
const selectedSubtitleTrack = ref("");
const seriesDurationSec = ref(0);
const displayedSeriesTimeSec = ref(0);
const timelineDraftSec = ref(0);
const timelineDragging = ref(false);
const playerPaused = ref(true);
const playerFullscreen = ref(false);
const playerControlsVisible = ref(true);
const seekingTimeline = ref(false);
const playerVolume = ref(1);
const playerMuted = ref(false);
const previousPlayerVolume = ref(1);
const playerPlaybackRate = ref(1);
const variantOptions = PLAY_VARIANTS.map(variant => ({
    label: VARIANT_TEXT_MAP[variant],
    value: variant
}));
const subtitleOptions = ref<Array<{ label: string; value: string }>>([
    { label: "关闭字幕", value: "" }
]);
const seriesEpisodeFileId = computed<number | null>(() => {
    const raw = Array.isArray(route.params.seriesEpisodeFileId) ? route.params.seriesEpisodeFileId[0] : route.params.seriesEpisodeFileId;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
});

const videoRef = ref<HTMLVideoElement | null>(null);
let hlsInstance: Hls | null = null;
let hlsManifestReady = false;
let pendingHlsStartPositionSec: number | null = null;
let destroyed = false;
let heartbeatTimer: number | null = null;
let pausedHeartbeatTimer: number | null = null;
let pausedSeriesTimeSec: number | null = null;
let switchingVariant = false;
let currentVariant: SeriesPlayVariant = "SOURCE";
let currentSessionId = "";
let heartbeatIntervalSec = 5;
let lastPlayerErrorAt = 0;
const playerLoading = computed(() => loading.value || seekingTimeline.value || switchingVariant);
let currentSubtitleTracks: SeriesPlaybackSubtitleTrack[] = [];
let selectedSubtitleTrackId = "";
let subtitleLoadToken = 0;
let subtitleCueCursor = 0;
let subtitleCues: Array<{ startSec: number; endSec: number; lines: string[] }> = [];
let assSubtitleRenderer: { destroy?: () => void } | null = null;
let subtitleRetryTimer: number | null = null;
let subtitleContextPollTimer: number | null = null;
let subtitleContextPollToken = 0;
type FullscreenDocument = Document & {
    webkitFullscreenElement?: Element | null;
    webkitExitFullscreen?: () => Promise<void> | void;
};
type FullscreenElement = HTMLElement & {
    webkitRequestFullscreen?: () => Promise<void> | void;
};

function getFullscreenElement(): Element | null {
    const doc = document as FullscreenDocument;
    return document.fullscreenElement || doc.webkitFullscreenElement || null;
}

async function requestStageFullscreen(): Promise<void> {
    const stage = playerStageRef.value as FullscreenElement | null;
    if (!stage) {
        return;
    }
    try {
        if (stage.requestFullscreen) {
            await stage.requestFullscreen();
            return;
        }
        if (stage.webkitRequestFullscreen) {
            await stage.webkitRequestFullscreen();
        }
    } catch (error) {
        console.error(error);
    }
}

async function togglePlayerFullscreen(): Promise<void> {
    showPlayerControls();
    const doc = document as FullscreenDocument;
    const stage = playerStageRef.value;
    if (!stage) {
        return;
    }
    try {
        const current = getFullscreenElement();
        if (current === stage) {
            if (document.exitFullscreen) {
                await document.exitFullscreen();
            } else if (doc.webkitExitFullscreen) {
                await doc.webkitExitFullscreen();
            }
            return;
        }
        await requestStageFullscreen();
    } catch (error) {
        console.error(error);
    }
}

function onFullscreenChange(): void {
    const stage = playerStageRef.value;
    const video = videoRef.value;
    const current = getFullscreenElement();
    playerFullscreen.value = Boolean(stage && current === stage);
    if (stage && video && current === video) {
        void requestStageFullscreen();
    }
}

function handleVideoDoubleClick(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    if (videoSingleClickTimer !== null) {
        window.clearTimeout(videoSingleClickTimer);
        videoSingleClickTimer = null;
    }
    void togglePlayerFullscreen();
}

async function toggleVideoPlayback(): Promise<void> {
    const previousIntent = playbackOperationState.getPlaybackIntent();
    const nextIntent = previousIntent === "playing"
        ? "paused"
        : "playing";
    const intentVersion = playbackOperationState.setPlaybackIntent(nextIntent);
    playerPaused.value = nextIntent === "paused";
    if (playerLoading.value) {
        return;
    }
    const video = videoRef.value;
    if (!video) {
        return;
    }
    try {
        if (nextIntent === "playing") {
            const loadStartPositionSec = resolveHlsLoadStart(
                video.currentTime,
                pendingHlsStartPositionSec
            );
            if (hlsInstance) {
                hlsInstance.startLoad(loadStartPositionSec);
            }
            await video.play();
            return;
        }
        video.pause();
    } catch (error) {
        console.error(error);
        if (playbackOperationState.restorePlaybackIntentIfCurrent(
            intentVersion,
            previousIntent
        )) {
            playerPaused.value = previousIntent === "paused";
            if (previousIntent === "paused" && hlsInstance) {
                hlsInstance.stopLoad();
            }
        }
    }
}

function handleVideoClick(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    if (videoSingleClickTimer !== null) {
        window.clearTimeout(videoSingleClickTimer);
        videoSingleClickTimer = null;
    }
    videoSingleClickTimer = window.setTimeout(() => {
        videoSingleClickTimer = null;
        void toggleVideoPlayback();
    }, VIDEO_SINGLE_CLICK_DELAY_MS);
}

function getCurrentPlaybackTime(): number {
    const video = videoRef.value;
    return video ? Math.max(0, Number(video.currentTime || 0)) : 0;
}

function getCurrentSeriesTime(): number {
    const video = videoRef.value;
    if (video?.paused && pausedSeriesTimeSec !== null) {
        return pausedSeriesTimeSec;
    }
    return Math.max(0, getCurrentPlaybackTime());
}

function syncSeriesTimelineState(): void {
    const seriesTime = getCurrentSeriesTime();
    const displayedTime = Math.floor(seriesTime);
    displayedSeriesTimeSec.value = displayedTime;
    if (!timelineDragging.value) {
        timelineDraftSec.value = displayedTime;
    }
    playerPaused.value = isPlaybackPaused();
}

function formatSeriesTime(value: number): string {
    const total = Math.max(0, Math.floor(Number(value) || 0));
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;
    if (hours > 0) {
        return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
    }
    return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function isPlaybackPaused(): boolean {
    const video = videoRef.value;
    return video ? Boolean(video.paused) : true;
}
const CJK_CHAR_REGEXP = /[\u3400-\u9fff]/;
const LATIN_CHAR_REGEXP = /[A-Za-z]/;
const ASS_CN_STYLE_HINT_REGEXP = /(?:^|[_\-\s])cn(?:$|[_\-\s])|中文|简体|繁体/i;
const SUBTITLE_RETRY_DELAY_MS = 1200;
const SUBTITLE_MAX_RETRY = 30;
const SUBTITLE_CONTEXT_POLL_DELAY_MS = 3000;
const SUBTITLE_CONTEXT_MAX_RETRY = 40;
const ASS_DEFAULT_PLAY_RES_X = 384;
const ASS_DEFAULT_PLAY_RES_Y = 288;
const ASS_METADATA_WAIT_TIMEOUT_MS = 4000;
const VIDEO_SINGLE_CLICK_DELAY_MS = 220;
const PLAYER_CONTROLS_HIDE_DELAY_MS = 2500;
const KEYBOARD_SEEK_STEP_SEC = 10;
let videoSingleClickTimer: number | null = null;
let playerControlsHideTimer: number | null = null;

function clearPlayerControlsHideTimer(): void {
    if (playerControlsHideTimer !== null) {
        window.clearTimeout(playerControlsHideTimer);
        playerControlsHideTimer = null;
    }
}

function schedulePlayerControlsHide(): void {
    clearPlayerControlsHideTimer();
    playerControlsHideTimer = window.setTimeout(() => {
        playerControlsHideTimer = null;
        if (!timelineDragging.value) {
            playerControlsVisible.value = false;
        }
    }, PLAYER_CONTROLS_HIDE_DELAY_MS);
}

function showPlayerControls(): void {
    playerControlsVisible.value = true;
    schedulePlayerControlsHide();
}

function resolvePlayUrl(rawUrl: string): string {
    if (!rawUrl) {
        return rawUrl;
    }
    if (/^https?:\/\//i.test(rawUrl)) {
        return rawUrl;
    }
    const baseUrl = String(import.meta.env.VITE_APP_INTERFACE_URL || "").trim();
    if (!baseUrl) {
        return rawUrl;
    }
    const normalizedBase = baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;
    const normalizedPath = rawUrl.startsWith("/") ? rawUrl : `/${rawUrl}`;
    const seriesBase = normalizedBase.endsWith("/series")
        ? normalizedBase
        : `${normalizedBase}/series`;
    return `${seriesBase}${normalizedPath}`;
}

function parseVariant(value: unknown): SeriesPlayVariant | null {
    const raw = Array.isArray(value) ? value[0] : value;
    if (typeof raw !== "string" || !raw.trim()) {
        return null;
    }
    const normalized = raw.trim().toUpperCase().replace("-", "_");
    if (normalized === "SOURCE" || raw.includes("原画")) {
        return "SOURCE";
    }
    if (normalized === "HIGH_1080P" || raw.includes("1080P 高")) {
        return "HIGH_1080P";
    }
    if (normalized === "LOW_1080P" || raw.includes("1080P 低")) {
        return "LOW_1080P";
    }
    return null;
}

function detectVariantFromUrl(url: string): SeriesPlayVariant | null {
    const normalized = String(url || "").toLowerCase();
    if (normalized.includes("/source/")) {
        return "SOURCE";
    }
    if (normalized.includes("/high-1080p/") || normalized.includes("/high_1080p/")) {
        return "HIGH_1080P";
    }
    if (normalized.includes("/low-1080p/") || normalized.includes("/low_1080p/")) {
        return "LOW_1080P";
    }
    return null;
}

function clearHeartbeat(): void {
    if (heartbeatTimer !== null) {
        window.clearInterval(heartbeatTimer);
        heartbeatTimer = null;
    }
}

function clearPausedHeartbeatTimer(): void {
    if (pausedHeartbeatTimer !== null) {
        window.clearTimeout(pausedHeartbeatTimer);
        pausedHeartbeatTimer = null;
    }
}

function schedulePausedHeartbeat(): void {
    clearPausedHeartbeatTimer();
    if (!playbackOperationState.shouldSchedulePausedHeartbeat(Date.now())) {
        return;
    }
    pausedHeartbeatTimer = window.setTimeout(() => {
        pausedHeartbeatTimer = null;
        void sendHeartbeat(true);
    }, 800);
}

function destroyPlayer(): void {
    clearPausedHeartbeatTimer();
    hlsManifestReady = false;
    pendingHlsStartPositionSec = null;
    subtitleLoadToken += 1;
    clearSubtitleRetry();
    subtitleCues = [];
    subtitleCueCursor = 0;
    destroyAssSubtitleRenderer();
    clearSubtitleOverlay();

    if (hlsInstance) {
        try {
            hlsInstance.stopLoad();
            hlsInstance.detachMedia();
            hlsInstance.destroy();
        } catch (error) {
            console.error(error);
        } finally {
            hlsInstance = null;
        }
    }

    const video = videoRef.value;
    if (video) {
        try {
            video.removeEventListener("play", onVideoPlay);
            video.removeEventListener("pause", onVideoPause);
            video.removeEventListener("loadedmetadata", onVideoLoadedMetadata);
            video.removeEventListener("timeupdate", onVideoTimeUpdate);
            video.removeEventListener("seeking", onVideoSeeking);
            video.removeEventListener("seeked", onVideoSeeked);
            video.removeEventListener("error", onVideoError);
            video.pause();
            video.removeAttribute("src");
            video.load();
        } catch (error) {
            console.error(error);
        }
    }
}

function updateSubtitleContext(subtitle: SeriesPlaybackPrepareResponse["subtitle"] | null | undefined): void {
    const tracks = Array.isArray(subtitle?.tracks) ? subtitle!.tracks : [];
    currentSubtitleTracks = tracks;
    subtitleOptions.value = [
        { label: "关闭字幕", value: "" },
        ...tracks.map(track => ({
            label: track.label || track.language || track.id,
            value: track.id
        }))
    ];
    if (tracks.length === 0) {
        clearSubtitleRetry();
        selectedSubtitleTrackId = "";
        selectedSubtitleTrack.value = "";
        subtitleCues = [];
        subtitleCueCursor = 0;
        destroyAssSubtitleRenderer();
        clearSubtitleOverlay();
        return;
    }
    const existing = selectedSubtitleTrackId && tracks.some(track => track.id === selectedSubtitleTrackId);
    if (existing) {
        selectedSubtitleTrack.value = selectedSubtitleTrackId;
        return;
    }
    selectedSubtitleTrackId = subtitle?.defaultTrackId
    && tracks.some(track => track.id === subtitle.defaultTrackId)
        ? subtitle.defaultTrackId
        : tracks[0].id;
    selectedSubtitleTrack.value = selectedSubtitleTrackId;
}

function clearSubtitleOverlay(): void {
    subtitlePrimaryText.value = "";
    subtitleSecondaryText.value = "";
}

function clearSubtitleRetry(): void {
    if (subtitleRetryTimer !== null) {
        window.clearTimeout(subtitleRetryTimer);
        subtitleRetryTimer = null;
    }
}

function clearSubtitleContextPoll(): void {
    subtitleContextPollToken += 1;
    if (subtitleContextPollTimer !== null) {
        window.clearTimeout(subtitleContextPollTimer);
        subtitleContextPollTimer = null;
    }
}

function isAssSubtitleTrack(track: SeriesPlaybackSubtitleTrack | null | undefined): boolean {
    const format = String(track?.format || "").trim().toLowerCase();
    return format === "ass" || format === "ssa";
}

function normalizeAssPlayRes(content: string): string {
    if (!content) {
        return content;
    }
    const useCrlf = content.includes("\r\n");
    const lines = content.replace(/\r/g, "").split("\n");
    const parseNumber = (line: string, key: "PlayResX" | "PlayResY"): number | null => {
        const matcher = line.match(new RegExp(`^\\s*${key}\\s*:\\s*([+-]?\\d+(?:\\.\\d+)?)\\s*$`, "i"));
        if (!matcher) {
            return null;
        }
        const parsed = Number(matcher[1]);
        return Number.isFinite(parsed) ? parsed : null;
    };

    let xIndex = -1;
    let yIndex = -1;
    let scriptInfoIndex = -1;
    for (let index = 0; index < lines.length; index += 1) {
        const line = lines[index];
        if (scriptInfoIndex < 0 && /^\s*\[Script Info\]\s*$/i.test(line)) {
            scriptInfoIndex = index;
        }
        if (xIndex < 0 && /^\s*PlayResX\s*:/i.test(line)) {
            xIndex = index;
        }
        if (yIndex < 0 && /^\s*PlayResY\s*:/i.test(line)) {
            yIndex = index;
        }
    }

    const currentX = xIndex >= 0 ? parseNumber(lines[xIndex], "PlayResX") : null;
    const currentY = yIndex >= 0 ? parseNumber(lines[yIndex], "PlayResY") : null;
    const invalidX = currentX === null || currentX <= 0;
    const invalidY = currentY === null || currentY <= 0;

    if (!invalidX && !invalidY) {
        return content;
    }

    if (xIndex >= 0) {
        lines[xIndex] = `PlayResX: ${ASS_DEFAULT_PLAY_RES_X}`;
    }
    if (yIndex >= 0) {
        lines[yIndex] = `PlayResY: ${ASS_DEFAULT_PLAY_RES_Y}`;
    }

    const missing: string[] = [];
    if (xIndex < 0) {
        missing.push(`PlayResX: ${ASS_DEFAULT_PLAY_RES_X}`);
    }
    if (yIndex < 0) {
        missing.push(`PlayResY: ${ASS_DEFAULT_PLAY_RES_Y}`);
    }
    if (missing.length > 0) {
        const insertAt = scriptInfoIndex >= 0 ? scriptInfoIndex + 1 : 0;
        lines.splice(insertAt, 0, ...missing);
    }
    const normalized = lines.join("\n");
    return useCrlf ? normalized.replace(/\n/g, "\r\n") : normalized;
}

function splitAssEventFields(raw: string, fieldCount: number): string[] | null {
    if (fieldCount <= 1) {
        return [raw];
    }
    const fields: string[] = [];
    let cursor = 0;
    for (let index = 0; index < fieldCount - 1; index += 1) {
        const commaIndex = raw.indexOf(",", cursor);
        if (commaIndex < 0) {
            return null;
        }
        fields.push(raw.slice(cursor, commaIndex));
        cursor = commaIndex + 1;
    }
    fields.push(raw.slice(cursor));
    return fields;
}

function removeOverlappingBilingualAssEvents(content: string): string {
    if (!content) {
        return content;
    }
    const useCrlf = content.includes("\r\n");
    const lines = content.replace(/\r/g, "").split("\n");
    const eventsHeaderIndex = lines.findIndex(line => /^\s*\[Events\]\s*$/i.test(line));
    if (eventsHeaderIndex < 0) {
        return content;
    }

    let formatIndex = -1;
    let sectionEnd = lines.length;
    for (let index = eventsHeaderIndex + 1; index < lines.length; index += 1) {
        const line = lines[index];
        if (formatIndex < 0 && /^\s*Format\s*:/i.test(line)) {
            formatIndex = index;
            continue;
        }
        if (/^\s*\[[^\]]+\]\s*$/i.test(line)) {
            sectionEnd = index;
            break;
        }
    }
    if (formatIndex < 0) {
        return content;
    }

    const formatLine = lines[formatIndex].replace(/^\s*Format\s*:\s*/i, "");
    const formatFields = formatLine.split(",").map(item => item.trim());
    const startFieldIndex = formatFields.findIndex(item => /^start$/i.test(item));
    const endFieldIndex = formatFields.findIndex(item => /^end$/i.test(item));
    const styleFieldIndex = formatFields.findIndex(item => /^style$/i.test(item));
    const textFieldIndex = formatFields.findIndex(item => /^text$/i.test(item));
    if (startFieldIndex < 0 || endFieldIndex < 0 || styleFieldIndex < 0 || textFieldIndex < 0) {
        return content;
    }

    type AssEventEntry = {
        lineIndex: number;
        start: string;
        end: string;
        style: string;
        text: string;
    };

    const entries: AssEventEntry[] = [];
    for (let index = formatIndex + 1; index < sectionEnd; index += 1) {
        const line = lines[index];
        if (!/^\s*Dialogue\s*:/i.test(line)) {
            continue;
        }
        const payload = line.replace(/^\s*Dialogue\s*:\s*/i, "");
        const fields = splitAssEventFields(payload, formatFields.length);
        if (!fields || fields.length <= textFieldIndex) {
            continue;
        }
        entries.push({
            lineIndex: index,
            start: fields[startFieldIndex]?.trim() || "",
            end: fields[endFieldIndex]?.trim() || "",
            style: fields[styleFieldIndex]?.trim() || "",
            text: fields[textFieldIndex]?.trim() || ""
        });
    }
    if (entries.length === 0) {
        return content;
    }

    const grouped = new Map<string, AssEventEntry[]>();
    for (const entry of entries) {
        const key = `${entry.start}|${entry.end}`;
        const list = grouped.get(key);
        if (list) {
            list.push(entry);
        } else {
            grouped.set(key, [entry]);
        }
    }

    const removeLineIndexes = new Set<number>();
    grouped.forEach(group => {
        if (group.length <= 1) {
            return;
        }
        const cnStyled = group.filter(item => ASS_CN_STYLE_HINT_REGEXP.test(item.style));
        if (cnStyled.length > 0) {
            group
                .filter(item => !ASS_CN_STYLE_HINT_REGEXP.test(item.style))
                .forEach(item => removeLineIndexes.add(item.lineIndex));
            return;
        }
        const cjkEvents = group.filter(item => CJK_CHAR_REGEXP.test(item.text));
        if (cjkEvents.length === 0) {
            return;
        }
        group
            .filter(item => LATIN_CHAR_REGEXP.test(item.text) && !CJK_CHAR_REGEXP.test(item.text))
            .forEach(item => removeLineIndexes.add(item.lineIndex));
    });
    if (removeLineIndexes.size === 0) {
        return content;
    }

    const filtered = lines.filter((_, index) => !removeLineIndexes.has(index)).join("\n");
    return useCrlf ? filtered.replace(/\n/g, "\r\n") : filtered;
}

function normalizeAssForDisplay(content: string): string {
    const playResNormalized = normalizeAssPlayRes(content);
    return removeOverlappingBilingualAssEvents(playResNormalized);
}

function destroyAssSubtitleRenderer(): void {
    assSubtitleActive.value = false;
    if (!assSubtitleRenderer) {
        return;
    }
    try {
        assSubtitleRenderer.destroy?.();
    } catch (error) {
        console.error(error);
    } finally {
        assSubtitleRenderer = null;
    }
}

async function waitForVideoMetadataReady(loadToken: number): Promise<boolean> {
    const video = videoRef.value;
    if (!video) {
        return false;
    }
    if (video.videoWidth > 0 && video.videoHeight > 0) {
        return true;
    }
    return new Promise(resolve => {
        let done = false;
        let pollTimer: number | null = null;
        const cleanup = () => {
            video.removeEventListener("loadedmetadata", onReady);
            video.removeEventListener("loadeddata", onReady);
            if (pollTimer !== null) {
                window.clearInterval(pollTimer);
                pollTimer = null;
            }
        };
        const finish = (ready: boolean) => {
            if (done) {
                return;
            }
            done = true;
            cleanup();
            resolve(ready);
        };
        const onReady = () => {
            finish(video.videoWidth > 0 && video.videoHeight > 0);
        };
        video.addEventListener("loadedmetadata", onReady);
        video.addEventListener("loadeddata", onReady);
        const startedAt = Date.now();
        pollTimer = window.setInterval(() => {
            if (loadToken !== subtitleLoadToken || !videoRef.value) {
                finish(false);
                return;
            }
            if (video.videoWidth > 0 && video.videoHeight > 0) {
                finish(true);
                return;
            }
            if (Date.now() - startedAt >= ASS_METADATA_WAIT_TIMEOUT_MS) {
                finish(false);
            }
        }, 50);
    });
}

async function renderAssSubtitle(content: string, loadToken: number): Promise<void> {
    const container = assSubtitleContainerRef.value;
    const media = videoRef.value;
    if (!container || !media) {
        return;
    }
    const metadataReady = await waitForVideoMetadataReady(loadToken);
    if (!metadataReady || loadToken !== subtitleLoadToken || !videoRef.value) {
        return;
    }
    const module = await import("assjs");
    if (loadToken !== subtitleLoadToken || !videoRef.value) {
        return;
    }
    const ASS = module.default as new (
        source: string,
        video: HTMLVideoElement,
        options: { container: HTMLElement; resampling?: "video_width" | "video_height" | "script_width" | "script_height" }
    ) => { destroy?: () => void };
    destroyAssSubtitleRenderer();
    assSubtitleActive.value = true;
    await nextTick();
    if (loadToken !== subtitleLoadToken || !videoRef.value) {
        return;
    }
    assSubtitleRenderer = new ASS(content, media, {
        container,
        resampling: "video_height"
    });
    if (!media.paused && !media.ended) {
        media.dispatchEvent(new Event("playing"));
    }
}

function splitBilingualSubtitleLine(rawText: string): [string, string] | null {
    const normalized = rawText.replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
    if (!normalized || !CJK_CHAR_REGEXP.test(normalized) || !LATIN_CHAR_REGEXP.test(normalized)) {
        return null;
    }

    const zhFirst = normalized.match(/^([\u3400-\u9FFF0-9\s，。！？：；、（）《》【】“”‘’·…—\-]+?)\s+([A-Za-z][\s\S]+)$/);
    if (zhFirst?.[1] && zhFirst[2]) {
        const zh = zhFirst[1].trim();
        const en = zhFirst[2].trim();
        if (zh && en) {
            return [zh, en];
        }
    }

    const enFirst = normalized.match(/^([A-Za-z0-9][A-Za-z0-9\s,.;:!?'"()\-\u2019\u2014]+?)\s+([\u3400-\u9FFF][\s\S]+)$/);
    if (enFirst?.[1] && enFirst[2]) {
        const en = enFirst[1].trim();
        const zh = enFirst[2].trim();
        if (zh && en) {
            return [zh, en];
        }
    }

    const firstLatin = normalized.search(LATIN_CHAR_REGEXP);
    const firstCjk = normalized.search(CJK_CHAR_REGEXP);
    if (firstLatin < 0 || firstCjk < 0 || firstLatin === firstCjk) {
        return null;
    }

    if (firstCjk < firstLatin) {
        const zh = normalized.slice(0, firstLatin).trim();
        const en = normalized.slice(firstLatin).trim();
        return zh && en ? [zh, en] : null;
    }
    const en = normalized.slice(0, firstCjk).trim();
    const zh = normalized.slice(firstCjk).trim();
    return zh && en ? [zh, en] : null;
}

function parseVttTimeToSec(raw: string): number | null {
    const normalized = raw.trim();
    const matcher = normalized.match(/^(?:(\d+):)?(\d{2}):(\d{2})\.(\d{3})$/);
    if (!matcher) {
        return null;
    }
    const hours = Number(matcher[1] || "0");
    const minutes = Number(matcher[2] || "0");
    const seconds = Number(matcher[3] || "0");
    const millis = Number(matcher[4] || "0");
    return hours * 3600 + minutes * 60 + seconds + millis / 1000;
}

function sanitizeSubtitleLine(rawLine: string): string {
    return rawLine
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<[^>]+>/g, "")
        .replace(/\u00a0/g, " ")
        .trim();
}

function parseVttCues(content: string): Array<{ startSec: number; endSec: number; lines: string[] }> {
    const lines = content.replace(/\r/g, "").split("\n");
    const cues: Array<{ startSec: number; endSec: number; lines: string[] }> = [];
    let index = 0;
    while (index < lines.length) {
        let current = lines[index].trim();
        if (!current || current === "WEBVTT") {
            index += 1;
            continue;
        }
        if (current.startsWith("NOTE")) {
            while (index < lines.length && lines[index].trim()) {
                index += 1;
            }
            continue;
        }
        if (current === "STYLE" || current === "REGION") {
            index += 1;
            while (index < lines.length && lines[index].trim()) {
                index += 1;
            }
            continue;
        }
        if (!current.includes("-->") && index + 1 < lines.length && lines[index + 1].includes("-->")) {
            index += 1;
            current = lines[index].trim();
        }
        if (!current.includes("-->")) {
            index += 1;
            continue;
        }
        const [startRaw, endWithSettings] = current.split("-->");
        const endRaw = String(endWithSettings || "").trim().split(/\s+/)[0];
        const startSec = parseVttTimeToSec(startRaw);
        const endSec = parseVttTimeToSec(endRaw);
        if (startSec === null || endSec === null || endSec <= startSec) {
            index += 1;
            continue;
        }
        index += 1;
        const cueLines: string[] = [];
        while (index < lines.length && lines[index].trim()) {
            const parsed = sanitizeSubtitleLine(lines[index]);
            if (parsed) {
                cueLines.push(...parsed.split("\n").map(item => item.trim()).filter(Boolean));
            }
            index += 1;
        }
        if (cueLines.length > 0) {
            cues.push({ startSec, endSec, lines: cueLines });
        }
    }
    return cues;
}

function normalizeCueLines(lines: string[]): [string, string] {
    const cleaned = lines.map(item => item.trim()).filter(Boolean);
    if (cleaned.length === 0) {
        return ["", ""];
    }
    if (cleaned.length === 1) {
        const split = splitBilingualSubtitleLine(cleaned[0]);
        return split ? split : [cleaned[0], ""];
    }
    const first = cleaned[0];
    const second = cleaned[1];
    const firstHasCjk = CJK_CHAR_REGEXP.test(first);
    const secondHasCjk = CJK_CHAR_REGEXP.test(second);
    const firstHasLatin = LATIN_CHAR_REGEXP.test(first);
    const secondHasLatin = LATIN_CHAR_REGEXP.test(second);
    if (firstHasLatin && !firstHasCjk && secondHasCjk) {
        return [second, first];
    }
    if (firstHasCjk && secondHasLatin) {
        return [first, second];
    }
    return [first, second];
}

function updateSubtitleByCurrentTime(): void {
    if (assSubtitleActive.value) {
        clearSubtitleOverlay();
        return;
    }
    const video = videoRef.value;
    if (!video || subtitleCues.length === 0) {
        clearSubtitleOverlay();
        return;
    }
    const currentTimeSec = getCurrentSeriesTime();
    let index = subtitleCueCursor;
    if (index < 0 || index >= subtitleCues.length) {
        index = 0;
    }
    let cue = subtitleCues[index];
    if (!cue || currentTimeSec < cue.startSec || currentTimeSec > cue.endSec) {
        index = subtitleCues.findIndex(item => currentTimeSec >= item.startSec && currentTimeSec <= item.endSec);
        if (index < 0) {
            clearSubtitleOverlay();
            return;
        }
        cue = subtitleCues[index];
    }
    subtitleCueCursor = index;
    const [primary, secondary] = normalizeCueLines(cue.lines);
    subtitlePrimaryText.value = primary;
    subtitleSecondaryText.value = secondary;
}

function shouldRetrySubtitleLoad(status: number): boolean {
    return status === 404 || status === 410 || status === 500 || status === 503;
}

function scheduleSubtitleRetry(track: SeriesPlaybackSubtitleTrack, loadToken: number, attempt: number): void {
    if (attempt >= SUBTITLE_MAX_RETRY || loadToken !== subtitleLoadToken) {
        return;
    }
    clearSubtitleRetry();
    subtitleRetryTimer = window.setTimeout(() => {
        if (loadToken !== subtitleLoadToken) {
            return;
        }
        void loadSelectedSubtitleCuesInternal(track, loadToken, attempt + 1);
    }, SUBTITLE_RETRY_DELAY_MS);
}

async function loadSelectedSubtitleCuesInternal(
    track: SeriesPlaybackSubtitleTrack,
    loadToken: number,
    attempt: number
): Promise<void> {
    try {
        const response = await fetch(resolvePlayUrl(track.url), {
            method: "GET"
        });
        if (!response.ok) {
            if (shouldRetrySubtitleLoad(response.status)) {
                scheduleSubtitleRetry(track, loadToken, attempt);
                return;
            }
            throw new Error(`subtitle request failed: ${response.status}`);
        }
        const content = await response.text();
        if (loadToken !== subtitleLoadToken) {
            return;
        }
        if (!content.trim()) {
            scheduleSubtitleRetry(track, loadToken, attempt);
            return;
        }
        clearSubtitleRetry();
        if (isAssSubtitleTrack(track)) {
            subtitleCues = [];
            subtitleCueCursor = 0;
            clearSubtitleOverlay();
            await renderAssSubtitle(normalizeAssForDisplay(content), loadToken);
            return;
        }
        destroyAssSubtitleRenderer();
        subtitleCues = parseVttCues(content);
        subtitleCueCursor = 0;
        updateSubtitleByCurrentTime();
    } catch (error) {
        console.error(error);
        subtitleCues = [];
        subtitleCueCursor = 0;
        destroyAssSubtitleRenderer();
        clearSubtitleOverlay();
    }
}

async function loadSelectedSubtitleCues(): Promise<void> {
    const track = currentSubtitleTracks.find(item => item.id === selectedSubtitleTrackId) || currentSubtitleTracks[0];
    clearSubtitleRetry();
    if (!track?.url) {
        subtitleCues = [];
        subtitleCueCursor = 0;
        destroyAssSubtitleRenderer();
        clearSubtitleOverlay();
        return;
    }
    const loadToken = ++subtitleLoadToken;
    await loadSelectedSubtitleCuesInternal(track, loadToken, 0);
}

function scheduleSubtitleContextPoll(variant: SeriesPlayVariant, attempt: number): void {
    if (attempt >= SUBTITLE_CONTEXT_MAX_RETRY || destroyed || !currentSessionId || isPlaybackPaused()) {
        return;
    }
    clearSubtitleContextPoll();
    const pollToken = subtitleContextPollToken;
    const requestedSessionId = currentSessionId;
    const canContinuePolling = (): boolean => !destroyed
        && pollToken === subtitleContextPollToken
        && currentSessionId === requestedSessionId
        && !isPlaybackPaused();
    subtitleContextPollTimer = window.setTimeout(() => {
        if (!canContinuePolling()) {
            return;
        }
        void (async () => {
            try {
                const subtitle = await getSeriesSubtitleContextApi(requestedSessionId);
                if (!canContinuePolling()) {
                    return;
                }
                if (!subtitle) {
                    scheduleSubtitleContextPoll(variant, attempt + 1);
                    return;
                }
                updateSubtitleContext(subtitle);
                if (currentSubtitleTracks.length > 0) {
                    clearSubtitleContextPoll();
                    void loadSelectedSubtitleCues();
                    return;
                }
                scheduleSubtitleContextPoll(variant, attempt + 1);
            } catch (error) {
                if (!canContinuePolling()) {
                    return;
                }
                console.error(error);
                scheduleSubtitleContextPoll(variant, attempt + 1);
            }
        })();
    }, SUBTITLE_CONTEXT_POLL_DELAY_MS);
}

function updateSubtitleContextForPrepared(prepared: SeriesPlaybackPrepareResponse, fallbackVariant: SeriesPlayVariant): void {
    clearSubtitleContextPoll();
    updateSubtitleContext(prepared.subtitle);
    if (currentSubtitleTracks.length > 0) {
        void loadSelectedSubtitleCues();
        return;
    }
    if (isPlaybackPaused()) {
        return;
    }
    const pollVariant = resolveEffectiveVariant(prepared.variant, prepared.playUrl, fallbackVariant);
    scheduleSubtitleContextPoll(pollVariant, 0);
}

function handleTimelineInput(event: Event): void {
    showPlayerControls();
    const input = event.target as HTMLInputElement | null;
    timelineDragging.value = true;
    timelineDraftSec.value = Math.max(0, Math.floor(Number(input?.value || 0)));
}

async function handleTimelineChange(event: Event): Promise<void> {
    showPlayerControls();
    const input = event.target as HTMLInputElement | null;
    const targetSec = Math.max(0, Math.floor(Number(input?.value || timelineDraftSec.value || 0)));
    timelineDragging.value = false;
    timelineDraftSec.value = targetSec;
    await seekSeriesTimeline(targetSec);
}

function applyPlayerAudioState(): void {
    const video = videoRef.value;
    if (!video) {
        return;
    }
    video.volume = playerVolume.value;
    video.muted = playerMuted.value || playerVolume.value === 0;
    video.playbackRate = playerPlaybackRate.value;
}

function handlePlayerVolumeInput(event: Event): void {
    showPlayerControls();
    const input = event.target as HTMLInputElement | null;
    const nextVolume = normalizePlayerVolume(Number(input?.value));
    playerVolume.value = nextVolume;
    if (nextVolume > 0) {
        previousPlayerVolume.value = nextVolume;
        playerMuted.value = false;
    } else {
        playerMuted.value = true;
    }
    applyPlayerAudioState();
}

function togglePlayerMute(): void {
    showPlayerControls();
    if (playerMuted.value || playerVolume.value === 0) {
        playerVolume.value = resolveMutedVolume(previousPlayerVolume.value, 0);
        playerMuted.value = false;
    } else {
        previousPlayerVolume.value = playerVolume.value;
        playerMuted.value = true;
    }
    applyPlayerAudioState();
}

function handlePlayerPlaybackRateUpdate(value: number | string | null): void {
    showPlayerControls();
    playerPlaybackRate.value = resolvePlayerPlaybackRate(Number(value));
    applyPlayerAudioState();
}

function getPlayerVolumeIcon(): string {
    if (playerMuted.value || playerVolume.value === 0) {
        return "material-symbols:volume-off-rounded";
    }
    return playerVolume.value < 0.5
        ? "material-symbols:volume-down-rounded"
        : "material-symbols:volume-up-rounded";
}

function handleKeyboardShortcut(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null;
    const tagName = target?.tagName?.toLowerCase();
    if (tagName === "input" || tagName === "textarea" || target?.isContentEditable) {
        return;
    }
    if (event.code === "Space") {
        event.preventDefault();
        void toggleVideoPlayback();
        return;
    }
    if (event.code === "ArrowLeft") {
        event.preventDefault();
        void seekSeriesTimeline(Math.max(0, getCurrentSeriesTime() - KEYBOARD_SEEK_STEP_SEC));
        return;
    }
    if (event.code === "ArrowRight") {
        event.preventDefault();
        const maxTime = seriesDurationSec.value > 0 ? seriesDurationSec.value : Number.MAX_SAFE_INTEGER;
        void seekSeriesTimeline(Math.min(maxTime, getCurrentSeriesTime() + KEYBOARD_SEEK_STEP_SEC));
    }
}

async function seekSeriesTimeline(targetSec: number): Promise<void> {
    const video = videoRef.value;
    const episodeId = seriesEpisodeFileId.value;
    if (playerLoading.value || episodeId === null || !video) {
        return;
    }
    const operationToken = playbackOperationState.begin(episodeId);
    clearSubtitleContextPoll();
    const absoluteTargetSec = normalizeAbsolutePlaybackTime(targetSec, seriesDurationSec.value);
    await runGuardedPlaybackOperation(
        active => {
            seekingTimeline.value = active;
        },
        async () => {
            let seekPrepared = false;
            try {
                clearPausedHeartbeatTimer();
                clearHeartbeat();
                if (playbackOperationState.getPlaybackIntent() === "playing") {
                    video.pause();
                }
                clearPausedHeartbeatTimer();
                if (hlsInstance) {
                    hlsInstance.stopLoad();
                }
                const prepared = await preparePlaybackUntilReady(operationToken, {
                    variant: currentVariant,
                    positionSec: absoluteTargetSec
                });
                if (
                    !prepared
                    || prepared.status !== "READY"
                    || !commitPreparedPlayback(operationToken, prepared)
                ) {
                    return;
                }
                pendingHlsStartPositionSec = null;
                video.currentTime = absoluteTargetSec;
                pausedSeriesTimeSec = absoluteTargetSec;
                syncSeriesTimelineState();
                updateSubtitleByCurrentTime();
                const shouldResume = playbackOperationState.getPlaybackIntent() === "playing";
                if (shouldResume) {
                    if (hlsInstance) {
                        hlsInstance.startLoad(absoluteTargetSec);
                    }
                    await video.play();
                } else if (hlsInstance) {
                    hlsInstance.stopLoad();
                }
                const finalShouldResume = playbackOperationState.getPlaybackIntent() === "playing";
                if (!finalShouldResume) {
                    video.pause();
                    if (hlsInstance) {
                        hlsInstance.stopLoad();
                    }
                }
                await sendHeartbeat(!finalShouldResume);
                if (finalShouldResume) {
                    startHeartbeat(heartbeatIntervalSec);
                }
                seekPrepared = true;
            } catch (error) {
                console.error(error);
                if (playbackOperationState.isCurrent(operationToken, seriesEpisodeFileId.value)) {
                    window.$message?.error?.("播放失败");
                }
            } finally {
                if (
                    !seekPrepared
                    && playbackOperationState.isCurrent(operationToken, seriesEpisodeFileId.value)
                ) {
                    const shouldResume = playbackOperationState.getPlaybackIntent() === "playing";
                    if (shouldResume) {
                        try {
                            if (hlsInstance) {
                                hlsInstance.startLoad(video.currentTime);
                            }
                            await video.play();
                            if (playbackOperationState.getPlaybackIntent() === "playing") {
                                startHeartbeat(heartbeatIntervalSec);
                            } else {
                                video.pause();
                                if (hlsInstance) {
                                    hlsInstance.stopLoad();
                                }
                                schedulePausedHeartbeat();
                            }
                        } catch (error) {
                            console.error(error);
                        }
                    } else {
                        try {
                            if (hlsInstance) {
                                hlsInstance.stopLoad();
                            }
                        } catch (error) {
                            console.error(error);
                        }
                        schedulePausedHeartbeat();
                    }
                }
            }
        },
        () => playbackOperationState.isCurrent(operationToken, seriesEpisodeFileId.value)
    );
}

async function handleVariantChange(value: string): Promise<void> {
    const nextVariant = parseVariant(value);
    if (!nextVariant) {
        selectedVariant.value = currentVariant;
        return;
    }
    selectedVariant.value = nextVariant;
    await switchVariant(nextVariant);
    selectedVariant.value = currentVariant;
}

function handleVariantSelectUpdate(value: unknown): void {
    void handleVariantChange(String(value || ""));
}

async function handleSubtitleTrackChange(trackId: string): Promise<void> {
    selectedSubtitleTrackId = String(trackId || "").trim();
    selectedSubtitleTrack.value = selectedSubtitleTrackId;
    subtitleLoadToken += 1;
    clearSubtitleRetry();
    subtitleCues = [];
    subtitleCueCursor = 0;
    destroyAssSubtitleRenderer();
    clearSubtitleOverlay();
    if (!selectedSubtitleTrackId) {
        return;
    }
    await loadSelectedSubtitleCues();
}

function handleSubtitleSelectUpdate(value: unknown): void {
    void handleSubtitleTrackChange(String(value || ""));
}

function resolveEffectiveVariant(responseVariant: unknown, playUrl: string, fallbackVariant: SeriesPlayVariant): SeriesPlayVariant {
    return detectVariantFromUrl(playUrl) || parseVariant(responseVariant) || fallbackVariant;
}

function startHeartbeat(intervalSec: number): void {
    clearPausedHeartbeatTimer();
    clearHeartbeat();
    const safeInterval = Math.max(2, Number(intervalSec) || 5);
    heartbeatTimer = window.setInterval(() => {
        void sendHeartbeat(false);
    }, safeInterval * 1000);
}

async function sendHeartbeat(forcePaused: boolean): Promise<void> {
    if (!currentSessionId || seriesEpisodeFileId.value === null) {
        return;
    }
    const requestedSessionId = currentSessionId;
    const requestedEpisodeId = seriesEpisodeFileId.value;
    const currentTimeSec = forcePaused && pausedSeriesTimeSec !== null
        ? pausedSeriesTimeSec
        : getCurrentSeriesTime();
    const paused = forcePaused || isPlaybackPaused();

    try {
        const result = await heartbeatSeriesPlaybackApi({
            sessionId: requestedSessionId,
            seriesEpisodeFileId: requestedEpisodeId,
            currentTimeSec: Math.max(0, currentTimeSec),
            paused,
            variant: currentVariant
        });
        if (
            currentSessionId !== requestedSessionId
            || seriesEpisodeFileId.value !== requestedEpisodeId
        ) {
            return;
        }
        const state = String(result?.sessionState || "");
        if (state === "ACTIVE") {
            return;
        }
        clearHeartbeat();
        if (state === "REPLACED") {
            window.$message?.warning?.("当前播放已被新的播放请求替换");
            return;
        }
        if (state === "EXPIRED") {
            window.$message?.warning?.("播放会话已过期，请重新进入播放页面");
        }
    } catch (error) {
        console.error(error);
    }
}

function handlePlayerError(): void {
    const now = Date.now();
    if (now - lastPlayerErrorAt < 2000) {
        return;
    }
    lastPlayerErrorAt = now;
    window.$message?.error?.("播放失败");
}

function handleFatalHlsError(): void {
    clearHeartbeat();
    clearPausedHeartbeatTimer();
    clearSubtitleContextPoll();
    playbackOperationState.invalidate();
    currentSessionId = "";
    loading.value = false;
    seekingTimeline.value = false;
    switchingVariant = false;
    handlePlayerError();
    destroyPlayer();
}

async function preparePlayback(operationToken: PlaybackOperationToken, params: {
    variant?: SeriesPlayVariant;
    positionSec?: number;
    silent?: boolean;
} = {}): Promise<SeriesPlaybackPrepareResponse | null> {
    if (!playbackOperationState.isCurrent(operationToken, seriesEpisodeFileId.value)) {
        return null;
    }
    const response = await prepareSeriesPlaybackApi({
        seriesEpisodeFileId: operationToken.episodeId,
        variant: params.variant,
        positionSec: params.positionSec
    });
    if (!playbackOperationState.isCurrent(operationToken, seriesEpisodeFileId.value)) {
        return null;
    }

    const parsedVariant = parseVariant(response.variant) || params.variant || currentVariant;
    const rawDurationSec = Number(response.durationSec);
    const responseDurationSec = Number.isFinite(rawDurationSec)
        ? Math.max(0, rawDurationSec)
        : 0;

    const resolvedPlayUrl = resolvePlayUrl(response.playUrl);

    if (!params.silent && response.status === "PREPARING" && parsedVariant === "SOURCE") {
        const hints = Array.isArray(response.hintCodes) ? response.hintCodes : [];
        if (hints.includes(SOURCE_SLOW_HINT_CODE)) {
            window.$message?.info?.("原画准备较慢，可切换到 1080P");
        }
        if (hints.includes(SUBTITLE_UNSUPPORTED_HINT_CODE)) {
            window.$message?.info?.("当前片源字幕不是可渲染的文本字幕（如 PGS），网页端暂不支持该类型。");
        }
    } else if (!params.silent) {
        const hints = Array.isArray(response.hintCodes) ? response.hintCodes : [];
        if (hints.includes(SUBTITLE_UNSUPPORTED_HINT_CODE)) {
            window.$message?.info?.("当前片源字幕不是可渲染的文本字幕（如 PGS），网页端暂不支持该类型。");
        }
    }
    if (!params.silent && response.status === "FAILED") {
        window.$message?.error?.("播放失败");
    }

    return {
        ...response,
        playUrl: resolvedPlayUrl,
        variant: parsedVariant,
        durationSec: responseDurationSec,
        subtitle: response.subtitle ?? null
    };
}

function commitPreparedPlayback(
    operationToken: PlaybackOperationToken,
    prepared: SeriesPlaybackPrepareResponse
): boolean {
    if (prepared.status !== "READY") {
        return false;
    }
    return playbackOperationState.commit(
        operationToken,
        seriesEpisodeFileId.value,
        () => {
            currentSessionId = prepared.sessionId || "";
            heartbeatIntervalSec = Math.max(2, Number(prepared.heartbeatIntervalSec) || 5);
            const durationSec = Number(prepared.durationSec);
            if (Number.isFinite(durationSec) && durationSec > 0) {
                seriesDurationSec.value = durationSec;
            }
        }
    );
}

function waitForPreparePoll(intervalMs: number): Promise<void> {
    return new Promise(resolve => window.setTimeout(resolve, intervalMs));
}

async function preparePlaybackUntilReady(operationToken: PlaybackOperationToken, params: {
    variant?: SeriesPlayVariant;
    positionSec?: number;
    silent?: boolean;
} = {}): Promise<SeriesPlaybackPrepareResponse | null> {
    const startedAt = Date.now();
    let prepared = await preparePlayback(operationToken, params);
    while (
        playbackOperationState.isCurrent(operationToken, seriesEpisodeFileId.value)
        && prepared?.status === "PREPARING"
        && Date.now() - startedAt < PLAYBACK_PREPARE_MAX_WAIT_MS
    ) {
        await waitForPreparePoll(PLAYBACK_PREPARE_POLL_INTERVAL_MS);
        prepared = await preparePlayback(operationToken, {
            ...params,
            silent: true
        });
    }
    if (
        playbackOperationState.isCurrent(operationToken, seriesEpisodeFileId.value)
        && !params.silent
        && prepared?.status === "PREPARING"
    ) {
        window.$message?.info?.("播放仍在准备中，请稍后重试");
    }
    return prepared;
}

async function switchVariant(nextVariant: SeriesPlayVariant): Promise<void> {
    const episodeId = seriesEpisodeFileId.value;
    const video = videoRef.value;
    if (playerLoading.value || !video || episodeId === null) {
        return;
    }
    if (nextVariant === currentVariant) {
        return;
    }
    const operationToken = playbackOperationState.begin(episodeId);
    clearSubtitleContextPoll();
    const previousVariant = currentVariant;
    const currentTimeSec = getCurrentSeriesTime();
    const shouldResume = !isPlaybackPaused();
    await runGuardedPlaybackOperation(
        active => {
            switchingVariant = active;
        },
        async () => {
            let switched = false;
            try {
                clearHeartbeat();
                clearPausedHeartbeatTimer();
                if (shouldResume) {
                    video.pause();
                }
                clearPausedHeartbeatTimer();
                if (hlsInstance) {
                    hlsInstance.stopLoad();
                }
                const prepared = await preparePlaybackUntilReady(operationToken, {
                    variant: nextVariant,
                    positionSec: currentTimeSec
                });
                if (
                    !prepared
                    || prepared.status !== "READY"
                    || !prepared.playUrl
                    || !commitPreparedPlayback(operationToken, prepared)
                ) {
                    currentVariant = previousVariant;
                    return;
                }
                const nextUrl = prepared.playUrl;
                const startSec = resolveAbsolutePlaybackStart(prepared, currentTimeSec);
                currentVariant = parseVariant(prepared.variant) || currentVariant;
                initPlayer(nextUrl, startSec, shouldResume);
                updateSubtitleContextForPrepared(prepared, nextVariant);
                if (shouldResume) {
                    startHeartbeat(heartbeatIntervalSec);
                } else {
                    void sendHeartbeat(true);
                }
                switched = true;
            } catch (error) {
                console.error(error);
                if (playbackOperationState.isCurrent(operationToken, seriesEpisodeFileId.value)) {
                    currentVariant = previousVariant;
                    window.$message?.error?.("播放失败");
                }
            } finally {
                if (
                    !switched
                    && playbackOperationState.isCurrent(operationToken, seriesEpisodeFileId.value)
                ) {
                    if (shouldResume) {
                        try {
                            if (hlsInstance) {
                                hlsInstance.startLoad(video.currentTime || currentTimeSec);
                            }
                            await video.play();
                            startHeartbeat(heartbeatIntervalSec);
                        } catch (error) {
                            console.error(error);
                        }
                    } else {
                        try {
                            if (hlsInstance) {
                                hlsInstance.stopLoad();
                            }
                        } catch (error) {
                            console.error(error);
                        }
                        schedulePausedHeartbeat();
                    }
                }
                if (playbackOperationState.isCurrent(operationToken, seriesEpisodeFileId.value)) {
                    selectedVariant.value = currentVariant;
                }
            }
        },
        () => playbackOperationState.isCurrent(operationToken, seriesEpisodeFileId.value)
    );
}

function initPlayer(url: string, seriesStartPositionSec: number, autoplay = true): void {
    destroyPlayer();

    const video = videoRef.value;
    if (!video) {
        return;
    }
    applyPlayerAudioState();

    const safeSeriesStartPositionSec = normalizeAbsolutePlaybackTime(
        seriesStartPositionSec,
        seriesDurationSec.value
    );
    pausedSeriesTimeSec = autoplay ? null : safeSeriesStartPositionSec;
    const initialSeriesTimeSec = Math.max(0, Math.floor(safeSeriesStartPositionSec));
    displayedSeriesTimeSec.value = initialSeriesTimeSec;
    timelineDraftSec.value = initialSeriesTimeSec;

    video.currentTime = 0;
    video.preload = "metadata";
    video.playsInline = true;
    video.controls = false;

    if (Hls.isSupported()) {
        hlsManifestReady = false;
        pendingHlsStartPositionSec = safeSeriesStartPositionSec;
        const hls = new Hls({
            autoStartLoad: false,
            startPosition: safeSeriesStartPositionSec,
            fragLoadPolicy: {
                default: {
                    maxTimeToFirstByteMs: 5000,
                    maxLoadTimeMs: 10000,
                    timeoutRetry: {
                        maxNumRetry: 60,
                        retryDelayMs: 1000,
                        maxRetryDelayMs: 1000,
                        backoff: "linear"
                    },
                    errorRetry: {
                        maxNumRetry: 60,
                        retryDelayMs: 1000,
                        maxRetryDelayMs: 1000,
                        backoff: "linear"
                    }
                }
            },
            maxBufferLength: 6,
            maxMaxBufferLength: 12,
            backBufferLength: 12,
            maxBufferHole: 0,
            maxFragLookUpTolerance: 0,
            nudgeOnVideoHole: false,
            highBufferWatchdogPeriod: 30,
            debug: false
        });

        hlsInstance = hls;

        hls.on(Hls.Events.MEDIA_ATTACHED, () => {
            hls.loadSource(url);
        });

        hls.on(Hls.Events.MANIFEST_PARSED, async () => {
            try {
                if (hlsInstance !== hls) {
                    return;
                }
                hlsManifestReady = true;
                if (autoplay) {
                    hls.startLoad(safeSeriesStartPositionSec);
                    await video.play();
                    if (hlsInstance === hls) {
                        pendingHlsStartPositionSec = null;
                    }
                } else {
                    hls.stopLoad();
                }
                syncSeriesTimelineState();
            } catch (error) {
                console.error(error);
                if (autoplay && hlsInstance === hls && video.paused) {
                    pendingHlsStartPositionSec = safeSeriesStartPositionSec;
                    playbackOperationState.setPlaybackIntent("paused");
                    playerPaused.value = true;
                    pausedSeriesTimeSec = safeSeriesStartPositionSec;
                    displayedSeriesTimeSec.value = initialSeriesTimeSec;
                    timelineDraftSec.value = initialSeriesTimeSec;
                    clearHeartbeat();
                    hls.stopLoad();
                    schedulePausedHeartbeat();
                }
            }
        });

        hls.on(Hls.Events.ERROR, (_event, data) => {
            console.error("hls.js error", JSON.stringify({
                type: data?.type,
                details: data?.details,
                fatal: data?.fatal,
                error: data?.error?.message,
                reason: data?.reason,
                responseCode: data?.response?.code,
                responseText: data?.response?.text,
                frag: data?.frag == null ? undefined : {
                    sn: data.frag.sn,
                    start: data.frag.start,
                    duration: data.frag.duration,
                    url: data.frag.url,
                },
            }));
            if (!data?.fatal) {
                return;
            }

            switch (data.type) {
                case Hls.ErrorTypes.MEDIA_ERROR:
                    try {
                        hls.recoverMediaError();
                    } catch (error) {
                        console.error(error);
                        handleFatalHlsError();
                    }
                    break;
                case Hls.ErrorTypes.NETWORK_ERROR:
                    try {
                        hls.stopLoad();
                        if (!video.paused) {
                            hls.startLoad(video.currentTime || 0);
                        }
                    } catch (error) {
                        console.error(error);
                        handleFatalHlsError();
                    }
                    break;
                default:
                    handleFatalHlsError();
                    break;
            }
        });

        video.addEventListener("play", onVideoPlay);
        video.addEventListener("pause", onVideoPause);
        video.addEventListener("loadedmetadata", onVideoLoadedMetadata);
        video.addEventListener("timeupdate", onVideoTimeUpdate);
        video.addEventListener("seeking", onVideoSeeking);
        video.addEventListener("seeked", onVideoSeeked);
        video.addEventListener("error", onVideoError);

        hls.attachMedia(video);
        return;
    }

    if (video.canPlayType("application/vnd.apple.mpegurl")) {
        video.src = url;
        const onLoadedMetadata = async () => {
            try {
                if (safeSeriesStartPositionSec > 0) {
                    video.currentTime = safeSeriesStartPositionSec;
                }
                if (autoplay) {
                    await video.play();
                }
                syncSeriesTimelineState();
            } catch (error) {
                console.error(error);
            } finally {
                video.removeEventListener("loadedmetadata", onLoadedMetadata);
            }
        };
        video.addEventListener("loadedmetadata", onLoadedMetadata);
        video.addEventListener("play", onVideoPlay);
        video.addEventListener("pause", onVideoPause);
        video.addEventListener("loadedmetadata", onVideoLoadedMetadata);
        video.addEventListener("timeupdate", onVideoTimeUpdate);
        video.addEventListener("seeking", onVideoSeeking);
        video.addEventListener("seeked", onVideoSeeked);
        video.addEventListener("error", onVideoError);
        return;
    }

    window.$message?.error?.("当前浏览器不支持 HLS 播放");
}
function onVideoPlay(): void {
    const video = videoRef.value;
    if (!video) {
        return;
    }
    playerPaused.value = false;
    pausedSeriesTimeSec = null;
    playbackOperationState.markPlaybackResumed();
    startHeartbeat(heartbeatIntervalSec);
    if (currentSubtitleTracks.length === 0) {
        scheduleSubtitleContextPoll(currentVariant, 0);
    }
    if (hlsInstance) {
        if (!hlsManifestReady) {
            return;
        }
        try {
            const loadStartPositionSec = resolveHlsLoadStart(
                video.currentTime,
                pendingHlsStartPositionSec
            );
            hlsInstance.startLoad(loadStartPositionSec);
            pendingHlsStartPositionSec = null;
        } catch (error) {
            console.error(error);
        }
    }
}

function onVideoPause(): void {
    const pausedAt = getCurrentSeriesTime();
    playerPaused.value = true;
    pausedSeriesTimeSec = pausedAt;
    displayedSeriesTimeSec.value = Math.floor(pausedAt);
    if (!timelineDragging.value) {
        timelineDraftSec.value = Math.floor(pausedAt);
    }
    clearSubtitleContextPoll();
    clearHeartbeat();
    if (!loading.value && !seekingTimeline.value && !switchingVariant) {
        schedulePausedHeartbeat();
    }
    if (hlsInstance) {
        try {
            hlsInstance.stopLoad();
        } catch (error) {
            console.error(error);
        }
    }
}

function onVideoLoadedMetadata(): void {
    syncSeriesTimelineState();
}

function onVideoTimeUpdate(): void {
    syncSeriesTimelineState();
    updateSubtitleByCurrentTime();
}

function onVideoSeeking(): void {
    const video = videoRef.value;
    if (!video) {
        return;
    }
    if (hlsInstance) {
        try {
            hlsInstance.stopLoad();
            if (!video.paused && !seekingTimeline.value) {
                hlsInstance.startLoad(video.currentTime || 0);
            }
        } catch (error) {
            console.error(error);
        }
    }
    syncSeriesTimelineState();
    updateSubtitleByCurrentTime();
}

function onVideoSeeked(): void {
    syncSeriesTimelineState();
    updateSubtitleByCurrentTime();
}

function onVideoError(): void {
    handlePlayerError();
}
function resolveInitialVariant(): SeriesPlayVariant {
    const queryVariant = parseVariant(route.query.variant);
    return queryVariant || "SOURCE";
}

async function bootstrapPlayback(): Promise<void> {
    const episodeId = seriesEpisodeFileId.value;
    if (episodeId === null) {
        return;
    }
    const operationToken = playbackOperationState.begin(episodeId);
    playbackOperationState.setPlaybackIntent("playing");
    seekingTimeline.value = false;
    switchingVariant = false;
    playerPaused.value = false;
    clearHeartbeat();
    clearSubtitleContextPoll();
    currentSessionId = "";
    heartbeatIntervalSec = 5;
    seriesDurationSec.value = 0;
    currentVariant = resolveInitialVariant();
    selectedVariant.value = currentVariant;
    updateSubtitleContext(null);
    destroyPlayer();

    await runGuardedPlaybackOperation(
        active => {
            loading.value = active;
        },
        async () => {
            try {
                const prepared = await preparePlaybackUntilReady(operationToken, {
                    variant: currentVariant
                });
                if (!prepared || prepared.status !== "READY" || !prepared.playUrl) {
                    return;
                }
                await nextTick();
                if (
                    destroyed
                    || !playbackOperationState.isCurrent(operationToken, seriesEpisodeFileId.value)
                    || !commitPreparedPlayback(operationToken, prepared)
                ) {
                    return;
                }
                const playUrl = prepared.playUrl;
                currentVariant = resolveEffectiveVariant(prepared.variant, playUrl, currentVariant);
                selectedVariant.value = currentVariant;
                const startSec = resolveAbsolutePlaybackStart(prepared, Number(prepared.resumePositionSec ?? 0));
                const shouldResume = playbackOperationState.getPlaybackIntent() === "playing";
                initPlayer(playUrl, startSec, shouldResume);
                updateSubtitleContextForPrepared(prepared, currentVariant);
                if (shouldResume) {
                    startHeartbeat(heartbeatIntervalSec);
                } else {
                    void sendHeartbeat(true);
                }
            } catch (error) {
                console.error(error);
                if (playbackOperationState.isCurrent(operationToken, seriesEpisodeFileId.value)) {
                    window.$message?.error?.("播放失败");
                }
            }
        },
        () => playbackOperationState.isCurrent(operationToken, seriesEpisodeFileId.value)
    );
}

function cleanupInvalidEpisodeRoute(): void {
    playbackOperationState.invalidate();
    clearHeartbeat();
    clearPausedHeartbeatTimer();
    clearSubtitleRetry();
    clearSubtitleContextPoll();
    currentSessionId = "";
    seriesDurationSec.value = 0;
    loading.value = false;
    seekingTimeline.value = false;
    switchingVariant = false;
    playerPaused.value = true;
    playbackOperationState.setPlaybackIntent("paused");
    updateSubtitleContext(null);
    destroyPlayer();
}

watch(
    () => [seriesEpisodeFileId.value, route.query.variant],
    async ([nextSeriesEpisodeFileId]) => {
        if (destroyed) {
            return;
        }
        if (!nextSeriesEpisodeFileId) {
            cleanupInvalidEpisodeRoute();
            return;
        }
        await bootstrapPlayback();
    },
    { immediate: true }
);

onMounted(() => {
    document.addEventListener("fullscreenchange", onFullscreenChange);
    document.addEventListener("webkitfullscreenchange", onFullscreenChange as EventListener);
    document.addEventListener("keydown", handleKeyboardShortcut);
    schedulePlayerControlsHide();
});

onBeforeUnmount(() => {
    destroyed = true;
    playbackOperationState.invalidate();
    void sendHeartbeat(true);
    if (videoSingleClickTimer !== null) {
        window.clearTimeout(videoSingleClickTimer);
        videoSingleClickTimer = null;
    }
    clearPlayerControlsHideTimer();
    document.removeEventListener("fullscreenchange", onFullscreenChange);
    document.removeEventListener("webkitfullscreenchange", onFullscreenChange as EventListener);
    document.removeEventListener("keydown", handleKeyboardShortcut);
    clearHeartbeat();
    clearSubtitleRetry();
    clearSubtitleContextPoll();
    destroyPlayer();
});
</script>

<template>
    <div class="series-play-page" :style="{ height: pageHeight }">
        <n-spin :show="playerLoading" class="player-spin" description="准备中...">
            <div
                ref="playerStageRef"
                class="player-stage"
                @mousemove="showPlayerControls"
                @touchstart="showPlayerControls"
            >
                <video
                    ref="videoRef"
                    class="player-video"
                    @click="handleVideoClick"
                    @dblclick="handleVideoDoubleClick"
                ></video>
                <div class="timeline-controls" :class="{ 'player-controls-hidden': !playerControlsVisible }">
                    <button class="timeline-play-button" type="button" :title="playerPaused ? '播放' : '暂停'" @click.stop="() => void toggleVideoPlayback()">
                        <Icon :icon="playerPaused ? 'material-symbols:play-arrow-rounded' : 'material-symbols:pause-rounded'" :width="26" :height="26" />
                    </button>
                    <div class="timeline-time">{{ formatSeriesTime(timelineDragging ? timelineDraftSec : displayedSeriesTimeSec) }}</div>
                    <input
                        class="timeline-slider"
                        type="range"
                        min="0"
                        :max="Math.max(seriesDurationSec, timelineDraftSec, displayedSeriesTimeSec, 1)"
                        step="1"
                        :value="timelineDragging ? timelineDraftSec : displayedSeriesTimeSec"
                        :disabled="seekingTimeline"
                        @input="handleTimelineInput"
                        @change="event => void handleTimelineChange(event)"
                    />
                    <div class="timeline-time timeline-time-total">{{ formatSeriesTime(Math.max(seriesDurationSec, timelineDraftSec, displayedSeriesTimeSec)) }}</div>
                    <div class="timeline-volume-control">
                        <button class="timeline-volume-button" type="button" :title="playerMuted || playerVolume === 0 ? '取消静音' : '静音'" @click.stop="togglePlayerMute">
                            <Icon :icon="getPlayerVolumeIcon()" :width="22" :height="22" />
                        </button>
                        <input
                            class="timeline-volume-slider"
                            type="range"
                            min="0"
                            max="1"
                            step="0.01"
                            :value="playerVolume"
                            aria-label="音量"
                            @click.stop
                            @input.stop="handlePlayerVolumeInput"
                        />
                    </div>
                    <button class="timeline-fullscreen-button" type="button" :title="playerFullscreen ? '退出全屏' : '全屏'" @click.stop="() => void togglePlayerFullscreen()">
                        <Icon :icon="playerFullscreen ? 'material-symbols:fullscreen-exit-rounded' : 'material-symbols:fullscreen-rounded'" :width="24" :height="24" />
                    </button>
                </div>
                <div class="play-controls" :class="{ 'player-controls-hidden': !playerControlsVisible }">
                    <div class="play-control-item">
                        <div class="play-control-label">清晰度</div>
                        <n-select
                            :value="selectedVariant"
                            :options="variantOptions"
                            size="small"
                            :consistent-menu-width="false"
                            class="play-select"
                            @update:value="handleVariantSelectUpdate"
                        />
                    </div>
                    <div class="play-control-item">
                        <div class="play-control-label">字幕</div>
                        <n-select
                            :value="selectedSubtitleTrack"
                            :options="subtitleOptions"
                            size="small"
                            :consistent-menu-width="false"
                            class="play-select"
                            @update:value="handleSubtitleSelectUpdate"
                        />
                    </div>
                    <div class="play-control-item">
                        <div class="play-control-label">倍速</div>
                        <n-select
                            :value="playerPlaybackRate"
                            :options="PLAYBACK_RATE_OPTIONS"
                            size="small"
                            :consistent-menu-width="false"
                            class="play-select"
                            @update:value="handlePlayerPlaybackRateUpdate"
                        />
                    </div>
                </div>
                <div ref="assSubtitleContainerRef" class="ass-subtitle-overlay"></div>
                <div v-if="subtitleVisible" class="subtitle-overlay">
                    <div class="subtitle-line subtitle-line-primary">{{ subtitlePrimaryText }}</div>
                    <div v-if="subtitleSecondaryText" class="subtitle-line subtitle-line-secondary">{{ subtitleSecondaryText }}</div>
                </div>
            </div>
        </n-spin>
    </div>
</template>

<style scoped>
.series-play-page {
    width: 100%;
    background: #000;
    overflow: hidden;
}

.player-spin {
    width: 100%;
    height: 100%;
}

.player-spin :deep(.n-spin-container),
.player-spin :deep(.n-spin-content) {
    height: 100%;
}

.player-spin :deep(.n-spin) {
    position: absolute;
    inset: 0;
    z-index: 80;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(0, 0, 0, 0.42);
}


.player-stage {
    width: 100%;
    height: 100%;
    overflow: hidden;
    position: relative;
}

.play-controls {
    position: absolute;
    top: 14px;
    right: 14px;
    z-index: 30;
    display: flex;
    gap: 10px;
    align-items: flex-start;
    opacity: 1;
    transition: opacity 180ms ease;
}

.timeline-controls {
    position: absolute;
    left: 18px;
    right: 18px;
    bottom: 16px;
    z-index: 32;
    display: grid;
    grid-template-columns: 42px minmax(54px, auto) minmax(120px, 1fr) minmax(54px, auto) minmax(136px, auto) 38px;
    gap: 10px;
    align-items: center;
    padding: 10px 12px;
    border-radius: 8px;
    background: rgba(0, 0, 0, 0.55);
    backdrop-filter: blur(2px);
    opacity: 1;
    transition: opacity 180ms ease;
}

.player-controls-hidden {
    opacity: 0;
    pointer-events: none;
}

.timeline-play-button,
.timeline-volume-button,
.timeline-fullscreen-button {
    width: 34px;
    height: 34px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border: 0;
    border-radius: 50%;
    color: #fff;
    background: rgba(255, 255, 255, 0.16);
    cursor: pointer;
}

.timeline-play-button:hover,
.timeline-volume-button:hover,
.timeline-fullscreen-button:hover {
    background: rgba(255, 255, 255, 0.24);
}

.timeline-time {
    color: rgba(255, 255, 255, 0.92);
    font-size: 13px;
    font-variant-numeric: tabular-nums;
    line-height: 1;
    text-align: center;
    white-space: nowrap;
}

.timeline-slider {
    width: 100%;
    accent-color: #4f8cff;
    cursor: pointer;
}

.timeline-slider:disabled {
    cursor: wait;
    opacity: 0.7;
}

.timeline-volume-control {
    display: inline-flex;
    align-items: center;
    gap: 6px;
}

.timeline-volume-button {
    flex: 0 0 auto;
}

.timeline-volume-slider {
    width: 88px;
    accent-color: #4f8cff;
    cursor: pointer;
}

.play-control-item {
    width: 152px;
    padding: 8px;
    border-radius: 10px;
    background: rgba(0, 0, 0, 0.45);
    backdrop-filter: blur(2px);
}

.play-control-label {
    margin-bottom: 6px;
    color: rgba(255, 255, 255, 0.9);
    font-size: 12px;
    line-height: 1;
}

.play-select {
    width: 100%;
}

.play-select :deep(.n-base-selection) {
    background: rgba(18, 18, 18, 0.88);
    border-color: rgba(255, 255, 255, 0.25);
}

.play-select :deep(.n-base-selection-label) {
    color: rgba(255, 255, 255, 0.95);
}





.ass-subtitle-overlay {
    position: absolute;
    inset: 0;
    z-index: 27;
    pointer-events: none;
}

.subtitle-overlay {
    position: absolute;
    left: 50%;
    transform: translateX(-50%);
    bottom: clamp(92px, 12vh, 132px);
    width: min(92%, 1100px);
    z-index: 28;
    pointer-events: none;
    text-align: center;
}

.subtitle-line {
    color: #fff;
    text-shadow: -1px 1px 0 rgba(0, 0, 0, 0.82), 1px 1px 0 rgba(0, 0, 0, 0.82), 1px -1px 0 rgba(0, 0, 0, 0.82), -1px -1px 0 rgba(0, 0, 0, 0.82);
    line-height: 1.35;
    word-break: break-word;
    white-space: pre-wrap;
}

.subtitle-line-primary {
    font-size: clamp(18px, 2.2vw, 31px);
}

.subtitle-line-secondary {
    margin-top: 2px;
    font-size: clamp(14px, 1.7vw, 24px);
}

.player-video {
    width: 100%;
    height: 100%;
    object-fit: contain;
    object-position: center;
    background: #000;
}

@media (max-width: 640px) {
    .timeline-controls {
        left: 10px;
        right: 10px;
        bottom: 10px;
        grid-template-columns: 38px minmax(46px, auto) minmax(80px, 1fr) minmax(46px, auto) minmax(100px, auto) 36px;
        gap: 7px;
        padding: 8px;
    }

    .timeline-time {
        font-size: 12px;
    }

    .timeline-volume-slider {
        width: 52px;
    }
}
</style>


