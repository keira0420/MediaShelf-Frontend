<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { Icon } from "@iconify/vue";
import { NScrollbar } from "naive-ui";
import {
    getMovieDetailApi,
    getMovieSourcePretranscodeStatusApi,
    getMovieSourcePretranscodeStatusByFileApi,
    parseMovieSubtitleApi,
    startMovieSourcePretranscodeApi
} from "@/apis";
import type {
    MovieCredit,
    MovieFile,
    MovieGetMovieResponse,
    MovieQueryType,
    MovieSource,
    MovieSourcePretranscodeResponse
} from "@/interface";
import { useTabStore, useThemeStore } from "@/store";

const theme = useThemeStore();
const tab = useTabStore();
const route = useRoute();
const router = useRouter();

const minHeight = computed(() => (theme.tab.height + theme.header.height));
const loading = ref(false);
const detail = ref<MovieGetMovieResponse | null>(null);
const imageError = ref(false);
const hoveredMovieFileId = ref<number | null>(null);
const sourcePretranscodeStateMap = ref<Record<number, MovieSourcePretranscodeResponse | null>>({});
const sourcePretranscodeStartingMap = ref<Record<number, boolean>>({});
const subtitleParsingMap = ref<Record<number, boolean>>({});
const isOuterScrollable = ref(window.innerWidth <= 1180);
const SOURCE_PRETRANSCODE_POLL_INTERVAL_MS = 1500;
let sourcePretranscodePollTimer: number | null = null;

const outerScrollComponent = computed(() => isOuterScrollable.value ? NScrollbar : "div");
const outerScrollClass = computed(() => isOuterScrollable.value ? "movie-detail-page-scroll" : "movie-detail-page-static");

function updateOuterScrollable(): void {
    isOuterScrollable.value = window.innerWidth <= 1180;
}

const movieId = computed<number | null>(() => {
    const raw = Array.isArray(route.params.id) ? route.params.id[0] : route.params.id;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
});

const movie = computed(() => detail.value?.movie ?? null);
const movieInfo = computed(() => detail.value?.movieInfo ?? null);
const genres = computed(() => detail.value?.genres ?? []);
const movieSources = computed<MovieSource[]>(() => detail.value?.movieSources ?? []);
const movieFiles = computed<MovieFile[]>(() => detail.value?.movieFiles ?? []);

function sortCreditList(list?: MovieCredit[]) {
    return [...(list ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);
}

const directors = computed<MovieCredit[]>(() => sortCreditList(detail.value?.directors));
const scriptwriters = computed<MovieCredit[]>(() => sortCreditList(detail.value?.scriptwriters));
const actors = computed<MovieCredit[]>(() => sortCreditList(detail.value?.actors));

const heroStyle = computed<Record<string, string>>(() => {
    if (!movie.value?.coverUrl || imageError.value) {
        return {};
    }
    return {
        backgroundImage: `url('${movie.value.coverUrl}')`
    };
});

function hasCover(): boolean {
    return Boolean(movie.value?.coverUrl) && !imageError.value;
}

function formatRating(value: number | null | undefined): string {
    if (value === null || value === undefined) {
        return "--";
    }
    return value.toFixed(1);
}

function formatNumber(value: number | null | undefined): string {
    if (value === null || value === undefined) {
        return "--";
    }
    return value.toLocaleString("zh-CN");
}

function formatFileSize(size: number | null | undefined): string {
    if (size === null || size === undefined || Number.isNaN(size)) {
        return "--";
    }
    if (size === 0) {
        return "0 B";
    }
    const units = ["B", "KB", "MB", "GB", "TB"];
    let index = 0;
    let value = size;
    while (value >= 1024 && index < units.length - 1) {
        value /= 1024;
        index += 1;
    }
    return `${value.toFixed(value >= 10 ? 1 : 2)} ${units[index]}`;
}

function textOrDash(value: string | null | undefined): string {
    if (!value) {
        return "--";
    }
    return value.trim() || "--";
}

function introText(): string {
    return textOrDash(movieInfo.value?.intro || movie.value?.summary);
}

function goBack(): void {
    router.back();
}

function goToMovieSearch(keyword: string | null | undefined, queryType: MovieQueryType): void {
    if (!keyword) {
        return;
    }
    const query = keyword.trim();
    if (!query) {
        return;
    }
    router.push({
        name: "movie",
        query: {
            query,
            queryType
        }
    });
}

function openMoviePlayer(file: MovieFile): void {
    if (movieId.value === null) {
        return;
    }
    const query: Record<string, string> = {};
    if (movie.value?.title) {
        query.title = movie.value.title;
    }
    router.push({
        name: "movie-play",
        params: {
            movieId: movieId.value,
            movieFileId: file.id
        },
        query
    });
}

function handleMovieFileHover(fileId: number): void {
    hoveredMovieFileId.value = fileId;
}

function clearMovieFileHover(fileId: number): void {
    if (hoveredMovieFileId.value === fileId) {
        hoveredMovieFileId.value = null;
    }
}

function isSourcePretranscodeRunning(status: string | null | undefined): boolean {
    return status === "PENDING" || status === "RUNNING";
}

function getSourcePretranscodeState(fileId: number): MovieSourcePretranscodeResponse | null {
    return sourcePretranscodeStateMap.value[fileId] || null;
}

function isSourcePretranscodeStarting(fileId: number): boolean {
    return Boolean(sourcePretranscodeStartingMap.value[fileId]);
}

function isSubtitleParsing(fileId: number): boolean {
    return Boolean(subtitleParsingMap.value[fileId]);
}

function shouldShowSourcePretranscodeButton(fileId: number): boolean {
    const state = getSourcePretranscodeState(fileId);
    return hoveredMovieFileId.value === fileId
        || isSourcePretranscodeStarting(fileId)
        || isSourcePretranscodeRunning(state?.status);
}

function shouldShowParseSubtitleButton(fileId: number): boolean {
    return hoveredMovieFileId.value === fileId || isSubtitleParsing(fileId);
}

function getSourcePretranscodeProgressText(fileId: number): string {
    if (isSourcePretranscodeStarting(fileId)) {
        return "0%";
    }
    const state = getSourcePretranscodeState(fileId);
    if (!state) {
        return "转码SOURCE";
    }
    const progress = Math.max(0, Math.min(100, Number(state.progressPercent) || 0));
    if (isSourcePretranscodeRunning(state.status) || state.status === "SUCCESS") {
        return `${progress}%`;
    }
    if (state.status === "FAILED") {
        return "重试转码";
    }
    return "转码SOURCE";
}

function hasRunningSourcePretranscode(): boolean {
    return Object.values(sourcePretranscodeStateMap.value)
        .some(item => isSourcePretranscodeRunning(item?.status));
}

function stopSourcePretranscodePolling(): void {
    if (sourcePretranscodePollTimer !== null) {
        window.clearInterval(sourcePretranscodePollTimer);
        sourcePretranscodePollTimer = null;
    }
}

function ensureSourcePretranscodePolling(): void {
    if (sourcePretranscodePollTimer !== null) {
        return;
    }
    sourcePretranscodePollTimer = window.setInterval(() => {
        void refreshRunningSourcePretranscodeProgress();
    }, SOURCE_PRETRANSCODE_POLL_INTERVAL_MS);
}

async function refreshRunningSourcePretranscodeProgress(): Promise<void> {
    const entries = Object.entries(sourcePretranscodeStateMap.value)
        .filter(([, value]) => value?.jobId && isSourcePretranscodeRunning(value.status));
    if (entries.length === 0) {
        stopSourcePretranscodePolling();
        return;
    }
    await Promise.all(entries.map(async ([fileIdText, value]) => {
        const fileId = Number(fileIdText);
        if (!Number.isFinite(fileId) || !value?.jobId) {
            return;
        }
        try {
            const latest = await getMovieSourcePretranscodeStatusApi(value.jobId);
            sourcePretranscodeStateMap.value = {
                ...sourcePretranscodeStateMap.value,
                [fileId]: latest
            };
        } catch (error) {
            console.error(error);
        }
    }));
    if (!hasRunningSourcePretranscode()) {
        stopSourcePretranscodePolling();
    }
}

async function loadSourcePretranscodeStatusByFile(files: MovieFile[]): Promise<void> {
    stopSourcePretranscodePolling();
    sourcePretranscodeStateMap.value = {};
    sourcePretranscodeStartingMap.value = {};
    if (!Array.isArray(files) || files.length === 0) {
        return;
    }
    const statusEntries = await Promise.all(files.map(async file => {
        try {
            const status = await getMovieSourcePretranscodeStatusByFileApi(file.id);
            return [file.id, status] as const;
        } catch (error) {
            console.error(error);
            return [file.id, null] as const;
        }
    }));
    const nextStateMap: Record<number, MovieSourcePretranscodeResponse | null> = {};
    for (const [fileId, status] of statusEntries) {
        nextStateMap[fileId] = status;
    }
    sourcePretranscodeStateMap.value = nextStateMap;
    if (hasRunningSourcePretranscode()) {
        ensureSourcePretranscodePolling();
    }
}

async function startSourcePretranscode(file: MovieFile): Promise<void> {
    if (!file?.id || isSourcePretranscodeStarting(file.id)) {
        return;
    }
    const currentState = getSourcePretranscodeState(file.id);
    if (currentState && isSourcePretranscodeRunning(currentState.status)) {
        ensureSourcePretranscodePolling();
        return;
    }
    sourcePretranscodeStartingMap.value = {
        ...sourcePretranscodeStartingMap.value,
        [file.id]: true
    };
    try {
        const status = await startMovieSourcePretranscodeApi(file.id);
        sourcePretranscodeStateMap.value = {
            ...sourcePretranscodeStateMap.value,
            [file.id]: status
        };
        if (isSourcePretranscodeRunning(status.status)) {
            ensureSourcePretranscodePolling();
        }
    } catch (error) {
        console.error(error);
        window.$message?.error?.("SOURCE 转码请求失败");
    } finally {
        sourcePretranscodeStartingMap.value = {
            ...sourcePretranscodeStartingMap.value,
            [file.id]: false
        };
    }
}

async function parseMovieSubtitle(file: MovieFile): Promise<void> {
    if (!file?.id || isSubtitleParsing(file.id)) {
        return;
    }
    subtitleParsingMap.value = {
        ...subtitleParsingMap.value,
        [file.id]: true
    };
    try {
        await parseMovieSubtitleApi(file.id);
        window.$message?.success?.("字幕解析已触发");
    } catch (error) {
        console.error(error);
        window.$message?.error?.("解析字幕请求失败");
    } finally {
        subtitleParsingMap.value = {
            ...subtitleParsingMap.value,
            [file.id]: false
        };
    }
}

function openSource(url: string): void {
    if (!url) {
        return;
    }
    window.open(url, "_blank", "noopener,noreferrer");
}

function onCoverError(): void {
    imageError.value = true;
}

async function fetchMovieDetail(): Promise<void> {
    if (movieId.value === null) {
        detail.value = null;
        stopSourcePretranscodePolling();
        sourcePretranscodeStateMap.value = {};
        sourcePretranscodeStartingMap.value = {};
        subtitleParsingMap.value = {};
        return;
    }
    loading.value = true;
    try {
        const data = await getMovieDetailApi(movieId.value);
        detail.value = data;
        imageError.value = false;
        tab.setTabTitle(route.path, data.movie?.title || "电影详情");
        await loadSourcePretranscodeStatusByFile(data.movieFiles ?? []);
    } catch (error) {
        detail.value = null;
        stopSourcePretranscodePolling();
        sourcePretranscodeStateMap.value = {};
        sourcePretranscodeStartingMap.value = {};
        subtitleParsingMap.value = {};
        console.error(error);
    } finally {
        loading.value = false;
    }
}

watch(movieId, () => {
    fetchMovieDetail();
}, { immediate: true });

onMounted(() => {
    updateOuterScrollable();
    window.addEventListener("resize", updateOuterScrollable);
});

onBeforeUnmount(() => {
    window.removeEventListener("resize", updateOuterScrollable);
    stopSourcePretranscodePolling();
});
</script>

<template>
    <div class="movie-detail-page" :class="{ 'movie-detail-page--dark': theme.darkMode }" :style="{ '--movie-detail-height': `calc(100vh - ${minHeight}px)` }">
        <component :is="outerScrollComponent" :class="outerScrollClass">
            <div class="movie-detail-scroll-body">
                <n-spin :show="loading">
                    <template v-if="movie && detail">
                        <n-card class="movie-detail-card hero-card rounded-0px">
                            <div class="hero-bg" :style="heroStyle"></div>
                            <div class="movie-detail-layout">
                                <div class="movie-poster-column">
                                    <div class="poster-shell">
                                        <img v-if="hasCover()" :src="movie.coverUrl || ''" :alt="movie.title" class="poster-img" @error="onCoverError" />
                                        <div v-else class="poster-placeholder">
                                            <Icon icon="material-symbols:movie-outline-rounded" :width="56" :height="56" />
                                        </div>
                                    </div>
                                </div>

                                <div class="movie-info-column">
                                    <div class="movie-info-stack">
                                        <div class="hero-title">{{ movie.title }}</div>
                                        <div class="hero-subtitle">{{ textOrDash(movie.originalTitle) }}</div>

                                        <div class="movie-tag-row">
                                            <n-tag type="primary" v-for="genre in genres" :key="genre" size="small" round class="hero-interactive-tag hero-filter-tag bg-primary text-white" @click="goToMovieSearch(genre, 'GENRE')">
                                                {{ genre }}
                                            </n-tag>
                                            <n-tag v-if="movieInfo?.country" size="small" round type="info" class="hero-interactive-tag hero-filter-tag bg-sky-700 text-white" @click="goToMovieSearch(movieInfo.country, 'COUNTRY')">
                                                {{ movieInfo.country }}
                                            </n-tag>
                                            <n-tag v-if="movieInfo?.language" size="small" round type="info" class="hero-interactive-tag hero-filter-tag bg-sky-700 text-white" @click="goToMovieSearch(movieInfo.language, 'LANGUAGE')">
                                                {{ movieInfo.language }}
                                            </n-tag>
                                            <n-tag v-if="movieInfo?.releaseDate" size="small" round>
                                                {{ movieInfo.releaseDate }}
                                            </n-tag>
                                            <n-tag v-if="movieInfo?.runtimeMinutes" size="small" round type="warning">
                                                {{ movieInfo.runtimeMinutes }} 分钟
                                            </n-tag>
                                        </div>

                                        <div class="stat-grid">
                                            <div class="stat-item">
                                                <div class="stat-label">评分</div>
                                                <div class="stat-value">{{ formatRating(movieInfo?.rating) }}</div>
                                            </div>
                                            <div class="stat-item">
                                                <div class="stat-label">评分人数</div>
                                                <div class="stat-value">{{ formatNumber(movieInfo?.ratingCount) }}</div>
                                            </div>
                                            <div class="stat-item">
                                                <div class="stat-label">时长</div>
                                                <div class="stat-value">{{ movieInfo?.runtimeMinutes ?? "--" }} 分钟</div>
                                            </div>
                                            <div class="stat-item">
                                                <div class="stat-label">上映日期</div>
                                                <div class="stat-value">{{ textOrDash(movieInfo?.releaseDate) }}</div>
                                            </div>
                                        </div>

                                        <div class="hero-detail-panels">
                                            <div class="hero-left-panels">
                                                <div class="hero-panel">
                                                    <div class="hero-panel-title">剧情简介</div>
                                                    <n-scrollbar class="hero-intro-scroll">
                                                        <div class="hero-intro-text">{{ introText() }}</div>
                                                    </n-scrollbar>
                                                </div>

                                                <div class="hero-panel">
                                                    <div class="hero-panel-title">文件资源</div>
                                                    <n-scrollbar class="hero-file-scroll">
                                                        <div v-if="movieFiles.length > 0" class="space-y-2 py-1 px-1">
                                                            <div v-for="file in movieFiles" :key="file.id" class="hero-file-item" @mouseenter="handleMovieFileHover(file.id)" @mouseleave="clearMovieFileHover(file.id)" @click="openMoviePlayer(file)">
                                                                <div class="flex items-center justify-between gap-2">
                                                                    <div class="flex items-center gap-2">
                                                                        <n-tag type="primary" size="small" class="bg-primary text-white">
                                                                            {{ file.ext.toUpperCase() }}
                                                                        </n-tag>
                                                                        <span class="text-xs text-gray-300">{{
                                                                            file.variant || "默认版本"
                                                                            }}</span>
                                                                    </div>
                                                                    <div class="flex items-center gap-2">
                                                                        <div class="text-xs text-white font-medium">
                                                                            {{ formatFileSize(file.fileSize) }}
                                                                        </div>
                                                                        <n-button v-show="shouldShowParseSubtitleButton(file.id)" size="tiny" type="info" secondary :loading="isSubtitleParsing(file.id)" @click.stop="parseMovieSubtitle(file)">
                                                                            解析字幕
                                                                        </n-button>
                                                                        <n-button v-show="shouldShowSourcePretranscodeButton(file.id)" size="tiny" type="primary" secondary :loading="isSourcePretranscodeStarting(file.id)" :disabled="isSourcePretranscodeRunning(getSourcePretranscodeState(file.id)?.status)" @click.stop="startSourcePretranscode(file)">
                                                                            {{ getSourcePretranscodeProgressText(file.id) }}
                                                                        </n-button>
                                                                    </div>
                                                                </div>
                                                                <div class="hero-file-path">{{ file.localFilePath }}</div>
                                                            </div>
                                                        </div>
                                                        <div v-else class="hero-muted-text">暂无文件资源</div>
                                                    </n-scrollbar>
                                                </div>
                                            </div>

                                            <div class="hero-panel hero-right-panel">
                                                <div class="hero-panel-title">主创信息</div>
                                                <div class="hero-credit-block">
                                                    <div class="hero-credit-title">导演</div>
                                                    <div class="hero-credit-tags">
                                                        <n-tag v-for="director in directors" :key="director.personId" size="small" round class="hero-interactive-tag hero-person-tag" @click="goToMovieSearch(director.personName, 'PERSON')">
                                                            {{ director.personName }}
                                                        </n-tag>
                                                        <span v-if="directors.length === 0" class="hero-muted-text">暂无导演信息</span>
                                                    </div>
                                                </div>

                                                <div class="hero-credit-block">
                                                    <div class="hero-credit-title">编剧</div>
                                                    <div class="hero-credit-tags">
                                                        <n-tag v-for="scriptwriter in scriptwriters" :key="scriptwriter.personId" size="small" round class="hero-interactive-tag hero-person-tag bg-primary text-white" type="info" @click="goToMovieSearch(scriptwriter.personName, 'PERSON')">
                                                            {{ scriptwriter.personName }}
                                                        </n-tag>
                                                        <span v-if="scriptwriters.length === 0" class="hero-muted-text">暂无编剧信息</span>
                                                    </div>
                                                </div>

                                                <div class="hero-credit-block">
                                                    <div class="hero-credit-title">演员</div>
                                                    <n-scrollbar class="hero-actor-scroll">
                                                        <div class="hero-actor-list">
                                                            <div v-for="actor in actors" :key="actor.personId" class="hero-actor-item">
                                                                <n-tag size="small" round class="hero-interactive-tag hero-person-tag" @click="goToMovieSearch(actor.personName, 'PERSON')">
                                                                    {{ actor.personName }}
                                                                </n-tag>
                                                                <span v-if="actor.characterName" class="hero-actor-role">饰 {{
                                                                    actor.characterName
                                                                    }}</span>
                                                            </div>
                                                            <span v-if="actors.length === 0" class="hero-muted-text">暂无演员信息</span>
                                                        </div>
                                                    </n-scrollbar>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </n-card>

                        <div>
                        </div>
                    </template>

                    <n-empty v-else description="未获取到电影详情">
                        <template #extra>
                            <n-button type="primary" @click="fetchMovieDetail">重试</n-button>
                        </template>
                    </n-empty>
                </n-spin>
            </div>
        </component>
    </div>
</template>

<style scoped>
.hero-card {
    position: relative;
    overflow: hidden;
    box-shadow: 0 16px 36px rgba(8, 12, 24, 0.36);
    border: 0px;
}

.hero-bg {
    position: absolute;
    inset: 0;
    background: linear-gradient(118deg, rgba(8, 13, 25, 0.94), rgba(12, 19, 33, 0.78) 52%, rgba(16, 22, 36, 0.68));
    background-size: cover;
    background-position: center;
    filter: saturate(1.02) contrast(0.96);
}

.hero-card::after {
    content: "";
    position: absolute;
    inset: 0;
    background: radial-gradient(circle at 18% 22%, rgba(255, 255, 255, 0.06), transparent 45%),
        linear-gradient(180deg, rgba(6, 10, 20, 0.1), rgba(6, 10, 20, 0.22));
    pointer-events: none;
}

.poster-shell {
    border-radius: 14px;
    overflow: hidden;
    box-shadow: 0 14px 34px rgba(0, 0, 0, 0.24);
    background: linear-gradient(135deg, var(--primary-color-active), rgba(156, 163, 175, 0.2));
    aspect-ratio: 3 / 4;
}

.poster-img {
    width: 100%;
    height: 100%;
    object-fit: cover;
}

.poster-placeholder {
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    color: #fff;
}

.hero-title {
    color: #fff;
    font-size: 30px;
    font-weight: 700;
    line-height: 1.25;
    text-shadow: 0 2px 8px rgba(0, 0, 0, 0.35);
}

.hero-subtitle {
    color: rgba(255, 255, 255, 0.9);
    font-size: 15px;
    text-shadow: 0 1px 6px rgba(0, 0, 0, 0.28);
}

.stat-grid {
    margin-top: 4px;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
}

.stat-item {
    border: 1px solid rgba(255, 255, 255, 0.24);
    border-radius: 10px;
    padding: 10px 12px;
    backdrop-filter: blur(8px);
    background: rgba(12, 18, 30, 0.58);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06);
}

.stat-label {
    color: rgba(255, 255, 255, 0.84);
    font-size: 12px;
}

.stat-value {
    margin-top: 4px;
    color: #fff;
    font-size: 18px;
    font-weight: 600;
    line-height: 1.2;
}

.hero-detail-panels {
    margin-top: 6px;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
}

.hero-left-panels {
    display: grid;
    grid-template-rows: minmax(0, 1fr) minmax(0, 1fr);
    gap: 10px;
}

.hero-panel {
    border: 1px solid rgba(255, 255, 255, 0.22);
    border-radius: 12px;
    padding: 12px;
    background: rgba(10, 16, 30, 0.64);
    backdrop-filter: blur(9px);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08);
}

.hero-panel-title {
    color: rgba(255, 255, 255, 0.98);
    font-size: 15px;
    font-weight: 600;
    margin-bottom: 10px;
}

.hero-intro-text {
    color: rgba(248, 250, 252, 0.94);
    font-size: 13px;
    line-height: 1.85;
    white-space: pre-wrap;
}

.hero-intro-scroll {
    max-height: 210px;
}

.hero-file-scroll {
    max-height: 180px;
}

.hero-file-item {
    border-radius: 8px;
    border: 1px solid rgba(255, 255, 255, 0.22);
    background: rgba(16, 25, 42, 0.68);
    padding: 8px 10px;
    cursor: pointer;
    transition: background 0.2s ease, transform 0.2s ease;
}

.hero-file-item:hover {
    background: rgba(18, 32, 57, 0.78);
    transform: scale(1.01);
}

.hero-file-item:active {
    transform: scale(0.998);
}

.hero-file-path {
    margin-top: 6px;
    color: rgba(248, 250, 252, 0.86);
    font-size: 12px;
    line-height: 1.5;
    word-break: break-all;
}

.hero-right-panel {
    min-height: 100%;
}

.hero-credit-block+.hero-credit-block {
    margin-top: 12px;
}

.hero-credit-title {
    color: rgba(255, 255, 255, 0.93);
    font-size: 13px;
    margin-bottom: 8px;
}

.hero-credit-tags {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
}

.hero-actor-scroll {
    max-height: 220px;
}

.hero-actor-list {
    display: grid;
    grid-template-columns: 1fr;
    gap: 8px;
    padding: 2px 1px;
}

.hero-actor-item {
    border-radius: 8px;
    border: 1px solid rgba(255, 255, 255, 0.22);
    background: rgba(16, 25, 42, 0.7);
    padding: 8px 10px;
    display: flex;
    align-items: center;
    gap: 6px;
    transition: background 0.2s ease;
}

.hero-actor-item:hover {
    background: rgba(18, 32, 57, 0.82);
}

.hero-interactive-tag {
    cursor: pointer;
    transition: filter 0.2s ease, transform 0.2s ease;
}

.hero-interactive-tag:hover {
    transform: scale(1.03);
    filter: brightness(1.08) saturate(1.03);
}

.hero-interactive-tag:active {
    transform: scale(0.99);
    filter: brightness(0.96);
}

.hero-filter-tag:hover {
    filter: brightness(1.12) saturate(1.05);
}

.hero-actor-role {
    color: rgba(255, 255, 255, 0.82);
    font-size: 12px;
}

.hero-muted-text {
    color: rgba(255, 255, 255, 0.78);
    font-size: 12px;
}

.source-item {
    border: 1px solid var(--n-border-color, #e5e7eb);
    border-radius: 10px;
    padding: 10px 12px;
}

.source-link {
    display: inline-block;
    margin-top: 8px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--primary-color);
    font-size: 13px;
    line-height: 1.5;
    text-align: left;
    cursor: pointer;
    word-break: break-all;
}

.source-link:hover {
    color: var(--primary-color-hover);
    text-decoration: underline;
}

@media (max-width: 1024px) {
    .hero-title {
        font-size: 24px;
    }

    .hero-detail-panels {
        grid-template-columns: repeat(1, minmax(0, 1fr));
    }

    .hero-left-panels {
        grid-template-rows: auto auto;
    }

    .hero-intro-scroll {
        max-height: 180px;
    }

    .hero-file-scroll {
        max-height: 150px;
    }

    .hero-actor-scroll {
        max-height: 180px;
    }
}

.movie-detail-page {
    --movie-hero-overlay: linear-gradient(120deg, rgba(248, 250, 252, 0.88), rgba(248, 250, 252, 0.68) 48%, rgba(241, 245, 249, 0.9));
    --movie-cover-filter: blur(40px) saturate(1.05) brightness(1.08);
    --movie-poster-bg: linear-gradient(135deg, var(--mc-accent-soft), rgba(148, 163, 184, 0.22));
    width: 100%;
    height: var(--movie-detail-height);
    min-height: 0;
    overflow: hidden;
    padding: 0;
    color: var(--mc-text);
    background: var(--mc-shell-bg);
}

.movie-detail-page-scroll {
    width: 100%;
    height: 100%;
}

.movie-detail-page-static {
    width: 100%;
    height: 100%;
    min-height: 0;
}

.movie-detail-scroll-body {
    height: 100%;
    min-height: 0;
}

.movie-detail-page--dark {
    --movie-hero-overlay: linear-gradient(120deg, rgba(6, 10, 20, 0.88), rgba(15, 23, 42, 0.72) 48%, rgba(6, 10, 20, 0.92));
    --movie-cover-filter: blur(44px) saturate(1.35) brightness(0.68);
    --movie-poster-bg: linear-gradient(135deg, rgba(56, 189, 248, 0.22), rgba(99, 102, 241, 0.2));
}

.movie-detail-card {
    position: relative;
    overflow: hidden;
    height: 100%;
    min-height: 0;
    border: 1px solid var(--mc-border-strong) !important;
    background: var(--mc-panel-bg) !important;
    box-shadow: var(--mc-highlight), var(--mc-shadow) !important;
    color: var(--mc-text);
}

.movie-detail-card :deep(.n-card__content) {
    position: relative;
    z-index: 1;
    height: 100%;
    min-height: 0;
    box-sizing: border-box;
    padding: clamp(14px, 2vw, 24px) !important;
}

.hero-card {
    border: 1px solid var(--mc-border-strong) !important;
    box-shadow: var(--mc-highlight), var(--mc-shadow) !important;
}

.hero-bg {
    background-color: var(--mc-panel-bg);
    background-size: cover;
    background-position: center;
    filter: var(--movie-cover-filter);
}

.hero-card::after {
    background: var(--movie-hero-overlay);
}

.poster-shell {
    border: 1px solid var(--mc-border-strong);
    border-radius: 12px;
    background: var(--movie-poster-bg);
    box-shadow: var(--mc-highlight), var(--mc-shadow);
}

.poster-placeholder {
    color: var(--mc-accent);
}

.hero-title {
    color: var(--mc-text);
    text-shadow: none;
}

.hero-subtitle {
    color: var(--mc-text-secondary);
    text-shadow: none;
}

.stat-item,
.hero-panel,
.hero-file-item,
.hero-actor-item {
    border: 1px solid var(--mc-border);
    background: var(--mc-card-bg);
    box-shadow: var(--mc-highlight);
    color: var(--mc-text);
    backdrop-filter: blur(var(--mc-blur));
    -webkit-backdrop-filter: blur(var(--mc-blur));
}

.stat-item {
    border-radius: 10px;
    transition: border-color 0.2s ease, transform 0.2s ease, box-shadow 0.2s ease;
}

.stat-item:hover,
.hero-file-item:hover,
.hero-actor-item:hover {
    z-index: 2;
    border-color: var(--mc-border-active);
    background: var(--mc-card-bg-hover);
    box-shadow: var(--mc-shadow);
}

.stat-label,
.hero-credit-title,
.hero-actor-role,
.hero-muted-text,
.hero-file-path,
.movie-detail-page .text-gray-300 {
    color: var(--mc-text-muted) !important;
}

.stat-value,
.hero-panel-title,
.hero-intro-text,
.movie-detail-page .text-white {
    color: var(--mc-text) !important;
}

.hero-panel-title {
    font-size: 15px;
    font-weight: 700;
}

.hero-panel {
    border-radius: 12px;
}

.hero-file-item {
    position: relative;
    border-radius: 10px;
    transform-origin: center;
    transition: background 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease, transform 0.2s ease;
}

.hero-file-item:hover {
    transform: scale(1.01);
}

.hero-actor-item {
    border-radius: 10px;
    transition: background 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
}

.hero-interactive-tag {
    color: var(--mc-text) !important;
}

.hero-interactive-tag:hover {
    filter: brightness(1.04) saturate(1.02);
}

.movie-detail-page :deep(.n-tag) {
    --n-border-radius: 999px !important;
    --n-color: var(--mc-card-bg) !important;
    --n-border: 1px solid var(--mc-border) !important;
    --n-text-color: var(--mc-text-secondary) !important;
    --n-color-checkable: var(--mc-card-bg) !important;
    --n-color-checked: var(--mc-accent-soft) !important;
    --n-text-color-checked: var(--mc-accent) !important;
    box-shadow: var(--mc-highlight);
}

.movie-detail-page :deep(.n-button) {
    --n-text-color: var(--mc-text-secondary) !important;
    --n-text-color-hover: var(--mc-text) !important;
    --n-border: 1px solid var(--mc-border) !important;
    --n-border-hover: 1px solid var(--mc-border-active) !important;
    --n-color: var(--mc-card-bg) !important;
    --n-color-hover: var(--mc-card-bg-hover) !important;
    --n-color-pressed: var(--mc-card-bg-hover) !important;
}

.movie-detail-page :deep(.n-button--primary-type),
.movie-detail-page :deep(.n-button--info-type) {
    --n-color: var(--mc-accent-soft) !important;
    --n-color-hover: var(--mc-card-bg-hover) !important;
    --n-text-color: var(--mc-accent) !important;
    --n-text-color-hover: var(--mc-accent) !important;
    --n-border: 1px solid var(--mc-border-active) !important;
    --n-border-hover: 1px solid var(--mc-border-active) !important;
}

.movie-detail-page :deep(.n-empty) {
    color: var(--mc-text-secondary);
}

.movie-detail-page :deep(.n-spin-container),
.movie-detail-page :deep(.n-spin-content) {
    height: 100%;
    min-height: 0;
}

@media (max-width: 1024px) {
    .movie-detail-card :deep(.n-card__content) {
        padding: 12px !important;
    }

    .stat-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }
}

@media (max-width: 640px) {
    .movie-detail-page {
        height: var(--movie-detail-height);
        min-height: 0;
        overflow: hidden;
    }

    .hero-title {
        font-size: 22px;
    }

    .stat-grid {
        grid-template-columns: 1fr;
    }

    .hero-panel {
        padding: 10px;
    }
}

.movie-detail-page {
    padding: 0;
}

.movie-detail-card {
    background:
        radial-gradient(circle at 8% 4%, var(--mc-accent-soft), transparent 34%),
        var(--mc-panel-bg) !important;
}

.movie-detail-card :deep(.n-card__content) {
    height: 100%;
    min-height: 0;
    box-sizing: border-box;
}

.movie-detail-layout {
    position: relative;
    z-index: 1;
    display: grid;
    grid-template-columns: clamp(260px, 23vw, 360px) minmax(0, 1fr);
    gap: clamp(18px, 2vw, 28px);
    align-items: stretch;
    height: 100%;
    min-height: 0;
}

.movie-poster-column {
    min-width: 0;
}

.movie-info-column {
    min-width: 0;
    min-height: 0;
}

.movie-info-stack {
    display: flex;
    flex-direction: column;
    gap: 14px;
    height: 100%;
    min-height: 0;
}

.movie-tag-row {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
}

.hero-bg {
    opacity: 0.7;
    filter: blur(56px) saturate(1.08) brightness(1.08);
}

.movie-detail-page--dark .hero-bg {
    opacity: 0.7;
    filter: blur(58px) saturate(1.2) brightness(0.78);
}

.hero-card::after {
    background:
        linear-gradient(120deg, var(--mc-panel-bg) 0%, rgba(255, 255, 255, 0.08) 48%, var(--mc-panel-bg) 100%),
        radial-gradient(circle at 82% 12%, var(--mc-accent-soft), transparent 34%);
}

.poster-shell {
    width: 100%;
    max-width: 360px;
    margin: 0 auto;
    border-radius: 10px;
}

.hero-title {
    font-size: clamp(28px, 2.3vw, 40px);
    letter-spacing: 0;
}

.hero-subtitle {
    min-height: 20px;
}

.stat-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 10px;
}

.stat-item {
    min-height: 78px;
    padding: 12px 14px;
    background: var(--mc-card-bg);
}

.stat-value {
    font-size: 18px;
}

.hero-detail-panels {
    display: grid;
    flex: 1 1 auto;
    grid-template-columns: minmax(0, 1.05fr) minmax(300px, 0.95fr);
    gap: 12px;
    min-height: 0;
}

.hero-left-panels {
    display: grid;
    grid-template-rows: minmax(0, 1fr) minmax(0, 1fr);
    min-height: 0;
}

.hero-panel {
    display: flex;
    flex-direction: column;
    min-height: 0;
    background: var(--mc-card-bg);
}

.hero-intro-scroll {
    flex: 1 1 auto;
    min-height: 0;
    max-height: none;
}

.hero-file-scroll {
    flex: 1 1 auto;
    min-height: 0;
    max-height: none;
}

.hero-right-panel {
    min-height: 0;
}

.hero-right-panel .hero-credit-block {
    flex: 0 0 auto;
    min-height: 0;
}

.hero-right-panel .hero-credit-block:last-child {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-height: 0;
}

.hero-actor-scroll {
    flex: 1 1 auto;
    min-height: 0;
    height: 100%;
    max-height: none;
}

.hero-actor-scroll :deep(.n-scrollbar-container),
.hero-actor-scroll :deep(.n-scrollbar-content) {
    min-height: 0;
}

.hero-file-item,
.hero-actor-item {
    background: rgba(255, 255, 255, 0.5);
}

.movie-detail-page--dark .hero-file-item,
.movie-detail-page--dark .hero-actor-item {
    background: rgba(15, 23, 42, 0.54);
}

.hero-file-item:hover,
.hero-actor-item:hover {
    background: var(--mc-card-bg-hover);
}

.movie-detail-page :deep(.n-tag) {
    background: var(--mc-card-bg) !important;
}

.movie-detail-page :deep(.n-tag--primary-type),
.movie-detail-page :deep(.n-tag--info-type),
.movie-detail-page :deep(.n-tag--warning-type) {
    --n-color: var(--mc-accent-soft) !important;
    --n-border: 1px solid var(--mc-border-active) !important;
    --n-text-color: var(--mc-accent) !important;
}

@media (max-width: 1180px) {
    .movie-detail-page {
        height: var(--movie-detail-height);
        min-height: 0;
        overflow: hidden;
    }

    .movie-detail-scroll-body {
        height: auto;
        min-height: 100%;
    }

    .movie-detail-card,
    .movie-detail-card :deep(.n-card__content),
    .movie-detail-layout,
    .movie-info-stack {
        height: auto;
    }

    .movie-detail-layout {
        grid-template-columns: minmax(220px, 300px) minmax(0, 1fr);
    }

    .stat-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .hero-detail-panels {
        grid-template-columns: 1fr;
        flex: 0 0 auto;
        min-height: 0;
    }

    .hero-left-panels {
        grid-template-rows: auto auto;
    }

    .hero-intro-scroll {
        max-height: 260px;
    }

    .hero-file-scroll {
        max-height: 240px;
    }

    .hero-right-panel .hero-credit-block:last-child {
        flex: 0 0 auto;
    }

    .hero-actor-scroll {
        flex: 0 0 auto;
        max-height: 220px;
    }

    .hero-actor-scroll :deep(.n-scrollbar-container) {
        max-height: 220px;
    }
}

@media (max-width: 760px) {
    .movie-detail-layout {
        grid-template-columns: 1fr;
    }

    .poster-shell {
        max-width: 260px;
    }

    .hero-title,
    .hero-subtitle {
        text-align: center;
    }

    .movie-tag-row {
        justify-content: center;
    }
}

@media (max-width: 640px) {
    .stat-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .hero-intro-scroll,
    .hero-file-scroll {
        max-height: 260px;
    }

    .hero-actor-scroll {
        max-height: 220px;
    }
}
</style>
<style>
@media (max-width: 1180px) {
    .hero-right-panel .hero-credit-block:last-child {
        flex: 0 0 auto;
    }

    .hero-actor-scroll {
        flex: 0 0 auto;
        height: min(320px, 42vh);
        max-height: 320px;
        min-height: 0;
    }

    .hero-actor-scroll .n-scrollbar-container {
        max-height: inherit;
    }
}

@media (max-width: 640px) {
    .hero-actor-scroll {
        height: min(260px, 42vh);
        max-height: 260px;
    }
}
</style>
