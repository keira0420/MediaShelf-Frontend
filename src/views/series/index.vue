<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { useRoute, useRouter, type LocationQueryValue } from "vue-router";
import { Icon } from "@iconify/vue";
import MarkdownIt from "markdown-it";
import { getSeriesSummaryApi, pageSeriesApi } from "@/apis";
import type { Series, SeriesQueryType, SeriesSummaryResponse, SeriesSummaryStatus } from "@/interface";
import { useThemeStore } from "@/store";
import { useBasicLayout } from "@/composables";

const theme = useThemeStore();
const { isMobile } = useBasicLayout();
const route = useRoute();
const router = useRouter();
const md = new MarkdownIt();
const bottomNavHeight = 60;
const pageMinHeight = computed(() => {
    if (isMobile.value) {
        return `calc(100dvh - ${theme.header.height + bottomNavHeight}px)`;
    }

    return `calc(100vh - ${theme.header.height + theme.tab.height}px)`;
});

const loading = ref(false);
const seriesList = ref<Series[]>([]);
const imageErrorMap = ref<Record<number, boolean>>({});
const seriesHovered = ref<number | null>(null);
const searchQuery = ref("");
const searchQueryType = ref<SeriesQueryType>("TITLE");
const currentPage = ref(1);
const pageInput = ref("1");
const pageSize = ref(12);
const totalItems = ref(0);
const syncingFromRoute = ref(false);

const totalPages = computed(() => Math.max(1, Math.ceil(totalItems.value / pageSize.value)));
const canPrevPage = computed(() => currentPage.value > 1);
const canNextPage = computed(() => currentPage.value < totalPages.value);

const validSeriesQueryTypes: SeriesQueryType[] = ["TITLE", "GENRE", "PERSON", "YEAR", "LANGUAGE", "COUNTRY"];

const queryTypeOptions: { label: string; value: SeriesQueryType }[] = [
    { label: "标题", value: "TITLE" },
    { label: "类型", value: "GENRE" },
    { label: "人物", value: "PERSON" },
    { label: "年份", value: "YEAR" },
    { label: "语言", value: "LANGUAGE" },
    { label: "国家", value: "COUNTRY" }
];

const summaryDrawerVisible = ref(false);
const summaryContent = ref("");
const summaryHtml = computed(() => md.render(summaryContent.value));
const activeSummarySeriesId = ref<number | null>(null);
const summaryStatus = ref<SeriesSummaryStatus | null>(null);
const summaryRequesting = ref(false);
const summaryRequestingSeriesId = ref<number | null>(null);
const summaryLoading = computed(() => summaryRequesting.value || summaryStatus.value === "GENERATING");
const drawerWidth = ref("30vw");
let summaryRequestSeq = 0;
let searchDebounceTimer: ReturnType<typeof setTimeout> | null = null;

function getRouteQueryValue(value: LocationQueryValue | LocationQueryValue[] | undefined): string {
    if (Array.isArray(value)) {
        return getRouteQueryValue(value[0]);
    }
    if (typeof value !== "string") {
        return "";
    }
    return value;
}

function parseRouteQueryType(value: string): SeriesQueryType | null {
    if (!value) {
        return null;
    }
    if (validSeriesQueryTypes.includes(value as SeriesQueryType)) {
        return value as SeriesQueryType;
    }
    return null;
}

function applyRouteSearchQuery(): boolean {
    const routeQuery = getRouteQueryValue(route.query.query).trim();
    const parsedQueryType = parseRouteQueryType(getRouteQueryValue(route.query.queryType));
    if (!routeQuery && !parsedQueryType) {
        return false;
    }

    const nextQueryType = parsedQueryType || "TITLE";
    const shouldSyncValues = searchQuery.value !== routeQuery || searchQueryType.value !== nextQueryType;
    if (shouldSyncValues) {
        syncingFromRoute.value = true;
        if (searchDebounceTimer) {
            clearTimeout(searchDebounceTimer);
            searchDebounceTimer = null;
        }
        searchQueryType.value = nextQueryType;
        searchQuery.value = routeQuery;
        currentPage.value = 1;
        nextTick(() => {
            syncingFromRoute.value = false;
        });
    }

    fetchSeries();
    return true;
}

function markImageError(id: number): void {
    imageErrorMap.value = {
        ...imageErrorMap.value,
        [id]: true
    };
}

function hasCover(series: Series): boolean {
    return Boolean(series.coverUrl) && !imageErrorMap.value[series.id];
}

function goToSeriesDetail(seriesId: number): void {
    router.push(`/series-detail/${seriesId}`);
}

function handleSeriesHover(seriesId: number): void {
    seriesHovered.value = seriesId;
}

function clearSeriesHover(): void {
    seriesHovered.value = null;
}

function applySummaryState(summary: SeriesSummaryResponse) {
    summaryStatus.value = summary.status;
    if (summary.status === "SUCCESS") {
        summaryContent.value = summary.result || "";
        return;
    }
    summaryContent.value = "";
}

async function fetchSummarySnapshot(seriesId: number) {
    if (summaryRequestingSeriesId.value === seriesId) {
        return;
    }

    const requestId = ++summaryRequestSeq;
    summaryRequesting.value = true;
    summaryRequestingSeriesId.value = seriesId;

    try {
        const summary = await getSeriesSummaryApi({ seriesId });
        if (requestId !== summaryRequestSeq || activeSummarySeriesId.value !== seriesId) {
            return;
        }
        applySummaryState(summary);
    } catch (error) {
        if (requestId !== summaryRequestSeq || activeSummarySeriesId.value !== seriesId) {
            return;
        }
        summaryStatus.value = "FAILED";
        summaryContent.value = "";
    } finally {
        if (requestId === summaryRequestSeq) {
            summaryRequesting.value = false;
            summaryRequestingSeriesId.value = null;
        }
    }
}

function handleSeriesSummaryClick(seriesId: number): void {
    summaryDrawerVisible.value = true;
    activeSummarySeriesId.value = seriesId;
    summaryStatus.value = "GENERATING";
    summaryContent.value = "";
    fetchSummarySnapshot(seriesId);
}

function retrySummary(): void {
    if (activeSummarySeriesId.value === null) {
        return;
    }
    summaryStatus.value = "GENERATING";
    summaryContent.value = "";
    fetchSummarySnapshot(activeSummarySeriesId.value);
}

function updateDrawerWidth() {
    const width = window.innerWidth;
    if (width < 640) {
        drawerWidth.value = "100vw";
        return;
    }
    if (width < 1024) {
        drawerWidth.value = "60vw";
        return;
    }
    drawerWidth.value = "30vw";
}

async function fetchSeries(): Promise<void> {
    loading.value = true;
    try {
        const result = await pageSeriesApi({
            page: currentPage.value,
            pageSize: pageSize.value,
            query: searchQuery.value.trim(),
            queryType: searchQueryType.value
        });
        seriesList.value = Array.isArray(result.records) ? result.records : [];
        totalItems.value = result.total || 0;
        imageErrorMap.value = {};
    } catch (error) {
        seriesList.value = [];
        totalItems.value = 0;
        console.error(error);
    } finally {
        loading.value = false;
    }
}

function handleSearch(): void {
    if (searchDebounceTimer) {
        clearTimeout(searchDebounceTimer);
        searchDebounceTimer = null;
    }
    currentPage.value = 1;
    fetchSeries();
}

function clearSearch(): void {
    if (!searchQuery.value) {
        handleSearch();
        return;
    }
    searchQuery.value = "";
}

function handlePageChange(page: number): void {
    currentPage.value = Math.min(Math.max(1, page), totalPages.value);
    fetchSeries();
}

function handlePageInputSubmit(): void {
    const page = Number.parseInt(pageInput.value, 10);
    if (!Number.isFinite(page)) {
        pageInput.value = String(currentPage.value);
        return;
    }
    handlePageChange(page);
}

onMounted(() => {
    const loadedFromRouteQuery = applyRouteSearchQuery();
    if (!loadedFromRouteQuery) {
        fetchSeries();
    }
    updateDrawerWidth();
    window.addEventListener("resize", updateDrawerWidth);
});

onUnmounted(() => {
    if (searchDebounceTimer) {
        clearTimeout(searchDebounceTimer);
        searchDebounceTimer = null;
    }
    if (summaryCloseTimer) {
        clearTimeout(summaryCloseTimer);
        summaryCloseTimer = null;
    }
    window.removeEventListener("resize", updateDrawerWidth);
});

watch(searchQuery, () => {
    if (syncingFromRoute.value) {
        return;
    }
    if (searchDebounceTimer) {
        clearTimeout(searchDebounceTimer);
    }
    searchDebounceTimer = setTimeout(() => {
        currentPage.value = 1;
        fetchSeries();
    }, 200);
});

watch(searchQueryType, () => {
    if (syncingFromRoute.value) {
        return;
    }
    if (searchDebounceTimer) {
        clearTimeout(searchDebounceTimer);
        searchDebounceTimer = null;
    }
    currentPage.value = 1;
    fetchSeries();
});

watch(currentPage, (page) => {
    pageInput.value = String(page);
});

watch(
    () => [route.query.query, route.query.queryType],
    () => {
        applyRouteSearchQuery();
    }
);

let summaryCloseTimer: ReturnType<typeof setTimeout> | null = null;

function resetSummaryState() {
    activeSummarySeriesId.value = null;
    summaryStatus.value = null;
    summaryContent.value = "";
    summaryRequesting.value = false;
    summaryRequestingSeriesId.value = null;
    summaryRequestSeq += 1;
}

watch(summaryDrawerVisible, (visible) => {
    if (visible) {
        if (summaryCloseTimer) {
            clearTimeout(summaryCloseTimer);
            summaryCloseTimer = null;
        }
        return;
    }
    // 关闭动画进行期间保留原内容，动画结束后再清理状态
    if (summaryCloseTimer) {
        clearTimeout(summaryCloseTimer);
    }
    summaryCloseTimer = setTimeout(() => {
        summaryCloseTimer = null;
        resetSummaryState();
    }, 350);
});
</script>

<template>
    <div class="series-page-root">
        <n-scrollbar class="series-page-scroll">
            <div class="series-page" :class="{ 'series-page--dark': theme.darkMode }" :style="{ minHeight: pageMinHeight }">
                <section class="series-shell">
                    <header class="series-topbar mc-glass">
                        <div class="series-topbar-left">
                            <div class="series-meta">
                                <span>{{ totalItems }} 部剧集</span>
                                <span v-if="searchQuery">检索：{{ searchQuery }}</span>
                            </div>
                        </div>
                        <div class="series-topbar-right">
                            <div class="series-search-type">
                                <span class="series-search-type-label">
                                    <Icon icon="material-symbols:filter-alt" :width="16" :height="16" />
                                    搜索类型
                                </span>
                                <n-radio-group v-model:value="searchQueryType" name="series-query-type">
                                    <n-space :size="14" wrap>
                                        <n-radio v-for="option in queryTypeOptions" :key="option.value" :value="option.value">
                                            {{ option.label }}
                                        </n-radio>
                                    </n-space>
                                </n-radio-group>
                            </div>
                            <div class="series-search-actions">
                                <n-input v-model:value="searchQuery" placeholder="输入剧集关键词搜索" clearable class="series-search" @keyup.enter="handleSearch">
                                    <template #prefix>
                                        <Icon icon="material-symbols:search-insights-rounded" />
                                    </template>
                                </n-input>
                                <n-button type="primary" @click="handleSearch">搜索</n-button>
                                <n-button quaternary @click="clearSearch">清空</n-button>
                            </div>
                        </div>
                    </header>

                    <n-spin :show="loading" class="series-content-spin">
                        <template v-if="seriesList.length > 0">
                            <div class="series-grid">
                                <div v-for="series in seriesList" :key="series.id" @mouseenter="handleSeriesHover(series.id)" @mouseleave="clearSeriesHover">
                                    <n-card class="series-card" hoverable @click="goToSeriesDetail(series.id)">
                                        <template #cover>
                                            <div class="series-cover-wrap">
                                                <img v-if="hasCover(series)" :src="series.coverUrl || ''" :alt="series.title" class="series-cover" @error="markImageError(series.id)" />
                                                <div v-else class="series-cover-placeholder">
                                                    <Icon icon="material-symbols:live-tv-outline-rounded" :width="40" :height="40" />
                                                </div>
                                            </div>
                                        </template>

                                        <n-button v-show="isMobile || seriesHovered === series.id" circle size="large" type="primary" class="summary-button" @click.stop="handleSeriesSummaryClick(series.id)">
                                            <Icon icon="mdi:brain-freeze-outline" :width="20" :height="20" />
                                        </n-button>

                                        <div class="series-card-body">
                                            <div class="series-title" :title="series.title">{{ series.title }}</div>
                                            <div class="series-subtitle">{{ series.originalTitle || "暂无原名" }}</div>
                                        </div>
                                    </n-card>
                                </div>
                            </div>
                        </template>

                        <n-empty v-else description="暂无剧集资源" class="mt-5vh">
                            <template #extra>
                                <n-button @click="fetchSeries">重新加载</n-button>
                            </template>
                        </n-empty>
                    </n-spin>

                    <div class="series-pagination" v-if="totalItems > 0">
                        <button class="series-pager-btn" type="button" :disabled="!canPrevPage" @click="handlePageChange(currentPage - 1)">
                            <Icon icon="material-symbols:chevron-left-rounded" :width="18" :height="18" />
                        </button>
                        <span class="series-pager-info">
                            <input v-model="pageInput" class="series-pager-input" type="number" min="1" :max="totalPages" @keyup.enter="handlePageInputSubmit" @blur="handlePageInputSubmit" />
                            <span class="series-pager-total">/ {{ totalPages }}</span>
                        </span>
                        <button class="series-pager-btn" type="button" :disabled="!canNextPage" @click="handlePageChange(currentPage + 1)">
                            <Icon icon="material-symbols:chevron-right-rounded" :width="18" :height="18" />
                        </button>
                    </div>

                    <n-drawer v-model:show="summaryDrawerVisible" :width="drawerWidth" placement="right" :mask-closable="true" resizable class="series-summary-drawer mc-summary-drawer">
                        <n-drawer-content closable>
                            <template #header>
                                <div class="mc-summary-header">
                                    <div class="mc-summary-emblem">
                                        <Icon icon="material-symbols:auto-awesome-outline-rounded" :width="20" :height="20" />
                                    </div>
                                    <div class="min-w-0">
                                        <div class="mc-summary-title">剧集 AI 总结</div>
                                        <div class="mc-summary-subtitle">智能抽取的剧情与看点速览</div>
                                    </div>
                                </div>
                            </template>

                            <n-spin :show="summaryLoading">
                                <div v-if="summaryStatus === 'GENERATING'" class="mc-summary-status mc-summary-status--loading">
                                </div>

                                <div v-else-if="summaryStatus === 'FAILED'" class="mc-summary-status mc-summary-status--error">
                                    <div class="mc-summary-status-circle mc-summary-status-circle--error">
                                        <Icon icon="material-symbols:cloud-off-outline-rounded" :width="28" :height="28" />
                                    </div>
                                    <div class="mc-summary-status-title">AI 总结生成失败</div>
                                    <div class="mc-summary-status-desc">服务繁忙或网络异常，可稍后重试。</div>
                                    <n-button type="primary" size="small" class="mc-summary-retry" @click="retrySummary">
                                        <Icon icon="material-symbols:refresh-rounded" :width="14" :height="14" />
                                        重新生成
                                    </n-button>
                                </div>

                                <div v-else-if="summaryStatus === 'SUCCESS' && summaryContent" class="mc-summary-content markdown-body summary-markdown" v-html="summaryHtml"></div>

                                <div v-else class="mc-summary-status mc-summary-status--empty">
                                    <div class="mc-summary-status-circle mc-summary-status-circle--empty">
                                        <Icon icon="material-symbols:summarize-outline-rounded" :width="28" :height="28" />
                                    </div>
                                    <div class="mc-summary-status-title">暂无总结内容</div>
                                    <div class="mc-summary-status-desc">点击列表上的 AI 按钮可获取总结。</div>
                                </div>
                            </n-spin>
                        </n-drawer-content>
                    </n-drawer>
                </section>
            </div>
        </n-scrollbar>
    </div>
</template>

<style scoped>
.series-page-root {
    width: 100%;
    height: 100%;
    min-height: 0;
}

.series-page-scroll {
    width: 100%;
    height: 100%;
}

.series-page {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    color: var(--mc-text);
}

.series-shell {
    position: relative;
    isolation: isolate;
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 14px;
    box-sizing: border-box;
    background: var(--mc-shell-bg);
    backdrop-filter: blur(9px);
    min-height: 100%;
    flex: 1 0 auto;
}

.series-shell::before {
    content: "";
    position: absolute;
    inset: 0;
    z-index: 0;
    pointer-events: none;
    background:
        radial-gradient(circle at 18% 22%, var(--mc-card-bg), transparent 45%),
        linear-gradient(180deg, rgba(6, 10, 20, 0.08), rgba(6, 10, 20, 0.18));
}

.series-shell>* {
    position: relative;
    z-index: 1;
}

.series-content-spin {
    flex: 1 1 auto;
    min-height: 0;
}

.series-content-spin :deep(.n-spin-container),
.series-content-spin :deep(.n-spin-content) {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-height: 0;
}

.series-content-spin :deep(.n-empty) {
    flex: 1 1 auto;
    justify-content: center;
}

/* 顶部工具栏 */
.series-topbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 16px;
    flex-shrink: 0;
}

.series-topbar-left,
.series-topbar-right {
    display: flex;
    align-items: center;
    gap: 12px;
}

.series-topbar-left {
    flex: 1 1 240px;
    min-width: 0;
}

.series-topbar-right {
    flex: 1 1 720px;
    flex-wrap: wrap;
    min-width: 0;
    justify-content: flex-end;
}

.series-search {
    flex: 1 1 240px;
    min-width: 0;
}

.series-search-actions {
    display: flex;
    flex: 1 1 420px;
    flex-wrap: nowrap;
    align-items: center;
    gap: 8px;
    min-width: 0;
}

.series-search-actions :deep(.n-button) {
    flex: 0 0 auto;
}

.series-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    color: var(--mc-text-secondary);
    font-size: 12px;
}

/* 搜索类型栏 */
.series-search-type {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    flex: 0 0 auto;
    min-width: 0;
}

.series-search-type-label {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--mc-text-secondary);
    font-size: 13px;
    font-weight: 600;
    white-space: nowrap;
}

.series-search-type-label> :deep(svg) {
    color: var(--mc-accent);
}

/* 卡片网格 */
.series-grid {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 18px;
}

.series-card {
    position: relative;
    cursor: pointer;
    overflow: hidden;
    border: 1px solid transparent;
    border-radius: 12px;
    transition: transform 0.2s ease, box-shadow 0.2s ease, background-color 0.2s ease, border-color 0.2s ease;
    transform-origin: center;
}

.series-card:hover {
    transform: scale(1.02);
    box-shadow: 0 10px 24px rgba(15, 23, 42, 0.16);
    background-color: var(--mc-card-bg-hover);
    border-color: var(--mc-border-active);
    z-index: 5;
}

.series-card:active {
    transform: scale(0.995);
}

.series-cover-wrap {
    position: relative;
    width: 100%;
    aspect-ratio: 3 / 4;
    overflow: hidden;
    background: linear-gradient(135deg, var(--mc-accent-soft), rgba(99, 102, 241, 0.18));
}

.series-cover {
    width: 100%;
    height: 100%;
    object-fit: cover;
    transition: transform 0.4s ease;
}

.series-card:hover .series-cover {
    transform: scale(1.06);
}

.series-cover-placeholder {
    display: flex;
    width: 100%;
    height: 100%;
    align-items: center;
    justify-content: center;
    color: var(--mc-accent);
}

.summary-button {
    position: absolute;
    top: 12px;
    right: 12px;
    z-index: 3;
    box-shadow: 0 8px 20px rgba(0, 0, 0, 0.22);
    color: #ffffff;
}

.series-summary-spinner,
.mc-summary-spinner {
    animation: series-spin 1s linear infinite;
}

@keyframes series-spin {
    to {
        transform: rotate(360deg);
    }
}

/* AI 抽屉通用（mc-summary-*） */
.mc-summary-header {
    display: flex;
    align-items: center;
    gap: 12px;
}

.mc-summary-emblem {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 38px;
    height: 38px;
    border-radius: 12px;
    color: #ffffff;
    background: linear-gradient(135deg, var(--mc-accent), rgba(168, 85, 247, 0.85));
    box-shadow: 0 10px 24px -10px var(--mc-accent), inset 0 1px 0 rgba(255, 255, 255, 0.35);
    flex-shrink: 0;
}

.mc-summary-title {
    font-size: 16px;
    font-weight: 800;
    color: var(--mc-text);
    line-height: 1.2;
}

.mc-summary-subtitle {
    margin-top: 2px;
    font-size: 12px;
    color: var(--mc-text-secondary);
}

.mc-summary-status {
    min-height: 220px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    gap: 10px;
    padding: 32px 16px;
    box-sizing: border-box;
}

.mc-summary-status-circle {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 72px;
    height: 72px;
    border-radius: 50%;
    color: var(--mc-accent);
    background: var(--mc-accent-soft);
    border: 1px solid var(--mc-border-active);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.25);
}

.mc-summary-status-circle--error {
    color: #f87171;
    background: rgba(248, 113, 113, 0.12);
    border-color: rgba(248, 113, 113, 0.35);
}

.mc-summary-status-circle--empty {
    color: var(--mc-text-muted);
    background: var(--mc-card-bg);
    border-color: var(--mc-border);
}

.mc-summary-status-title {
    margin-top: 6px;
    font-size: 15px;
    font-weight: 700;
    color: var(--mc-text);
}

.mc-summary-status-desc {
    font-size: 13px;
    color: var(--mc-text-secondary);
    max-width: 360px;
}

.mc-summary-retry {
    margin-top: 6px;
}

.mc-summary-content {
    padding: 18px 6px 4px;
}

.mc-summary-content :deep(h1) {
    margin-top: 1.4em;
}

.mc-summary-content :deep(h1:first-child),
.mc-summary-content :deep(h2:first-child),
.mc-summary-content :deep(p:first-child) {
    margin-top: 0;
}

.series-card-body {
    padding: 12px 14px 14px;
    display: flex;
    flex-direction: column;
    gap: 6px;
}

.series-title {
    color: var(--mc-text);
    font-size: 16px;
    font-weight: 700;
    line-height: 1.4;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.series-subtitle {
    color: var(--mc-text-secondary);
    font-size: 13px;
    line-height: 1.4;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

/* 分页 */
.series-pagination {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    justify-content: center;
    gap: 6px;
    width: fit-content;
    margin: 8px auto 0;
    padding-top: 4px;
}

.series-pager-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    border: 1px solid var(--mc-border);
    border-radius: 999px;
    background: var(--mc-card-bg);
    color: var(--mc-text);
    cursor: pointer;
    transition: background 0.2s ease, transform 0.2s ease, border-color 0.2s ease, color 0.2s ease;
}

.series-pager-btn:hover:not(:disabled) {
    background: var(--mc-accent-soft);
    border-color: var(--mc-border-active);
    color: var(--mc-text);
    transform: scale(1.05);
}

.series-pager-btn:active:not(:disabled) {
    transform: scale(0.96);
}

.series-pager-btn:disabled {
    cursor: not-allowed;
    opacity: 0.38;
}

.series-pager-info {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 30px;
    gap: 4px;
    min-width: 64px;
    padding: 0 10px;
    border: 1px solid var(--mc-border);
    border-radius: 999px;
    background: var(--mc-card-bg);
    color: var(--mc-text);
    font-size: 12px;
    font-weight: 700;
}

.series-pager-input {
    width: 42px;
    height: 24px;
    border: 1px solid var(--mc-border);
    border-radius: 999px;
    background: var(--mc-card-bg-hover);
    color: var(--mc-text);
    font: inherit;
    font-variant-numeric: tabular-nums;
    outline: none;
    text-align: center;
}

.series-pager-input:focus {
    background: var(--mc-accent-soft);
    border-color: var(--mc-border-active);
}

.series-pager-input::-webkit-outer-spin-button,
.series-pager-input::-webkit-inner-spin-button {
    margin: 0;
    appearance: none;
}

.series-pager-total {
    color: var(--mc-text-secondary);
    font-variant-numeric: tabular-nums;
}

/* Markdown 内容主题化 */
.markdown-body {
    font-size: 14px;
    color: var(--mc-text);
    line-height: 1.75;
}

.summary-markdown :deep(h1),
.summary-markdown :deep(h2),
.summary-markdown :deep(h3) {
    font-weight: 700;
    margin-top: 1em;
    margin-bottom: 0.5em;
    color: var(--mc-text);
}

.summary-markdown :deep(h1) {
    font-size: 1.6rem;
    border-bottom: 1px solid var(--mc-border);
    padding-bottom: 0.3em;
}

.summary-markdown :deep(h2) {
    font-size: 1.3rem;
}

.summary-markdown :deep(h3) {
    font-size: 1.1rem;
}

.summary-markdown :deep(p) {
    margin: 0.5em 0;
}

.summary-markdown :deep(ul) {
    padding-left: 1.2em;
    margin: 0.5em 0;
    list-style: disc;
}

.summary-markdown :deep(ul > li) {
    margin: 0.3em 0;
    padding-left: 0.2em;
}

.summary-markdown :deep(ul > li::marker) {
    color: var(--mc-text-muted);
    font-size: 0.8em;
}

.summary-markdown :deep(ol) {
    padding-left: 1.3em;
    margin: 0.5em 0;
    list-style: decimal;
}

.summary-markdown :deep(code) {
    background-color: var(--mc-accent-soft);
    padding: 2px 6px;
    border-radius: 6px;
    font-family: Menlo, Monaco, Consolas, monospace;
    font-size: 0.9em;
    color: var(--mc-accent);
}

.summary-markdown :deep(pre) {
    background-color: var(--mc-card-bg);
    padding: 1em;
    border-radius: 10px;
    border: 1px solid var(--mc-border);
    overflow-x: auto;
    font-size: 0.9em;
    line-height: 1.6;
}

.summary-markdown :deep(pre code) {
    background: transparent;
    padding: 0;
    color: var(--mc-text);
}

.summary-markdown :deep(blockquote) {
    border-left: 4px solid var(--mc-accent);
    padding-left: 1em;
    color: var(--mc-text-secondary);
    font-style: italic;
    margin: 1em 0;
}

.summary-markdown :deep(strong) {
    color: var(--mc-accent);
    font-weight: 700;
}

@media (max-width: 1280px) {
    .series-grid {
        grid-template-columns: repeat(4, minmax(0, 1fr));
    }
}

@media (max-width: 1024px) {
    .series-grid {
        grid-template-columns: repeat(3, minmax(0, 1fr));
    }
}

@media (max-width: 820px) {
    .series-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }
}

@media (max-width: 640px) {
    .series-shell {
        padding: 10px;
        gap: 10px;
    }

    .series-grid {
        grid-template-columns: repeat(1, minmax(0, 1fr));
        gap: 14px;
    }

    .series-topbar-right {
        justify-content: flex-start;
    }

    .series-search-type {
        flex: 0 0 100%;
        width: 100%;
        order: -1;
    }

    .series-search {
        flex: 1 1 auto;
        min-width: 0;
    }

    .series-search-actions {
        flex: 1 1 100%;
        width: 100%;
    }

    .series-title {
        font-size: 15px;
    }
}
</style>

<style>
.series-page .n-input {
    --n-border-radius: 10px !important;
    --n-color: var(--mc-card-bg) !important;
    --n-color-focus: var(--mc-card-bg-hover) !important;
    --n-text-color: var(--mc-text) !important;
    --n-placeholder-color: var(--mc-text-muted) !important;
    --n-border: 1px solid var(--mc-border) !important;
    --n-border-hover: 1px solid var(--mc-border-active) !important;
    --n-border-focus: 1px solid var(--mc-border-active) !important;
    --n-box-shadow-focus: 0 0 0 3px var(--mc-accent-soft) !important;
    --n-caret-color: var(--mc-accent) !important;
}

.series-page .n-input .n-input__input-el {
    color: var(--mc-text);
}

.series-page .n-input .n-input__prefix {
    color: var(--mc-text-muted);
}

.series-page .n-input--focus .n-input__prefix {
    color: var(--mc-accent);
}

.series-page .n-button {
    --n-border-radius: 10px !important;
    --n-text-color: var(--mc-text-secondary) !important;
    --n-text-color-hover: var(--mc-text) !important;
    --n-text-color-pressed: var(--mc-text) !important;
    --n-border: 1px solid var(--mc-border) !important;
    --n-border-hover: 1px solid var(--mc-border-active) !important;
    --n-border-pressed: 1px solid var(--mc-border-active) !important;
    --n-color: var(--mc-card-bg) !important;
    --n-color-hover: var(--mc-card-bg-hover) !important;
    --n-color-pressed: var(--mc-card-bg-hover) !important;
    box-shadow: var(--mc-highlight), 0 10px 22px rgba(15, 23, 42, 0.08);
    transition: transform 0.18s ease, box-shadow 0.18s ease, filter 0.18s ease;
}

.series-page .n-button--primary-type {
    --n-color: var(--mc-accent) !important;
    --n-color-hover: var(--mc-accent-hover) !important;
    --n-color-pressed: var(--mc-accent) !important;
    --n-border: 1px solid var(--mc-accent) !important;
    --n-border-hover: 1px solid var(--mc-accent-hover) !important;
    --n-border-pressed: 1px solid var(--mc-accent) !important;
    --n-text-color: #ffffff !important;
    --n-text-color-hover: #ffffff !important;
    --n-text-color-pressed: #ffffff !important;
    box-shadow: 0 14px 28px -14px var(--mc-accent), var(--mc-highlight);
}

.series-page .n-button:hover:not(.n-button--disabled) {
    transform: translateY(-1px);
}

.series-page .n-button:active:not(.n-button--disabled) {
    transform: translateY(0) scale(0.98);
}

.series-page .n-radio {
    --n-text-color: var(--mc-text-secondary) !important;
    --n-text-color-active: var(--mc-text) !important;
}

.series-page .n-radio .n-radio__dot {
    --n-color: var(--mc-card-bg) !important;
    --n-color-active: var(--mc-accent) !important;
}

.series-page .n-card.series-card {
    --n-border-radius: 12px !important;
    --n-color: var(--mc-card-bg) !important;
    --n-color-modal: var(--mc-card-bg) !important;
    --n-border-color: var(--mc-border) !important;
    --n-title-text-color: var(--mc-text) !important;
    --n-text-color: var(--mc-text) !important;
    --n-box-shadow: none !important;
}

.series-summary-drawer .n-drawer-content {
    --n-color: var(--mc-panel-bg-solid) !important;
    --n-border-color: var(--mc-border) !important;
    --n-text-color: var(--mc-text) !important;
    --n-title-text-color: var(--mc-text) !important;
    backdrop-filter: blur(20px) saturate(1.3);
    box-shadow: var(--mc-shadow-strong);
}

.series-summary-drawer .n-drawer-header {
    padding: 16px 18px !important;
}

.series-summary-drawer .n-drawer-header__main {
    width: 100%;
}

.series-summary-drawer .n-drawer-body-content-wrapper {
    padding: 14px 18px 20px !important;
}

.mc-summary-drawer .n-base-close {
    color: var(--mc-text-secondary) !important;
    border-radius: 5px;
}

.mc-summary-drawer .n-base-close::before,
.mc-summary-drawer .n-base-close:focus::before,
.mc-summary-drawer .n-base-close:active::before {
    background: transparent !important;
}

.mc-summary-drawer .n-base-close:hover {
    color: var(--mc-accent) !important;
}

.mc-summary-drawer .n-base-close:hover::before {
    background: var(--mc-accent-soft) !important;
}
</style>

