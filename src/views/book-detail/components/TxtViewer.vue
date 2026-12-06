<template>
    <div class="txt-viewer-page p-4 w-full h-full md:w-7/10 lg:max-w-6/10 mx-auto flex flex-col min-h-0">
        <n-spin :show="loading" class="flex-1 min-h-0 reader-spin">
            <n-scrollbar ref="scrollbarRef" :class="readerContainerClass" content-class="px-6 py-4" @scroll="handleScroll">
                <div ref="readerContentRef" class="txt-reader-content">
                    <n-button type="primary" circle size="large" class="summary-button txt-illustration-button txt-illustration-action" :loading="illustrationLoading" :title="'AI 配图'" @click.stop="handleIllustrationClick">
                        <template v-if="!illustrationLoading">
                            <Icon icon="material-symbols:image-search-rounded" :width="24" :height="24" />
                        </template>
                    </n-button>

                    <div v-for="(chunk, chunkIndex) in visibleChunks" :key="chunkIndex + startIndex">
                        <div v-for="(line, lineIndex) in chunk.split('\n')" :key="chunkIndex + '-' + lineIndex" :class="[
                            'txt-reader-line',
                            getLineClass(line),
                            {
                                'txt-reader-line--marked': hasLineIllustration(getGlobalLineIndex(chunkIndex, lineIndex))
                            }
                        ]">
                            <span>{{ line }}</span>
                            <n-button v-if="hasLineIllustration(getGlobalLineIndex(chunkIndex, lineIndex))" type="primary" circle size="small" class="txt-line-illustration-marker txt-illustration-action" title="查看已生成配图" @click.stop="openExistingIllustrations(getLineIllustrations(getGlobalLineIndex(chunkIndex, lineIndex)))">
                                <Icon icon="material-symbols:image-rounded" :width="17" :height="17" />
                            </n-button>
                        </div>
                    </div>
                </div>
            </n-scrollbar>
        </n-spin>

        <n-empty v-if="!loading && totalChunks.length === 0" description="无内容，请选择书籍" />

        <n-modal v-model:show="illustrationModalVisible" :mask-closable="false" :close-on-esc="!illustrationLoading" :block-scroll="false" class="picture-modal-wrap">
            <n-card :title="illustrationModalTitle" class="picture-modal txt-illustration-modal" :closable="!illustrationLoading" @close="closeIllustrationModal">
                <n-spin :show="illustrationLoading">
                    <div v-if="illustrationLoading" class="txt-illustration-status">
                    </div>
                    <div v-else-if="illustrationImageUrl" class="txt-illustration-result">
                        <n-button type="primary" circle size="large" class="txt-illustration-nav-button txt-illustration-nav-button--prev" title="上一张" :disabled="!hasPreviousIllustration" @click.stop="showPreviousIllustration">
                            <Icon icon="material-symbols:chevron-left-rounded" :width="24" :height="24" />
                        </n-button>
                        <img :src="illustrationImageUrl" alt="AI 配图" />
                        <n-button type="primary" circle size="large" class="txt-illustration-nav-button txt-illustration-nav-button--next" title="下一张" :disabled="!hasNextIllustration" @click.stop="showNextIllustration">
                            <Icon icon="material-symbols:chevron-right-rounded" :width="24" :height="24" />
                        </n-button>
                    </div>
                    <div v-else class="txt-illustration-status">
                        <div class="txt-illustration-status-title">暂无图片</div>
                    </div>
                </n-spin>
            </n-card>
        </n-modal>
    </div>
</template>

<script setup lang="ts">
import { computed, defineProps, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import type { ScrollbarInst } from "naive-ui";
import { useMessage } from "naive-ui";
import { Icon } from "@iconify/vue";
import axios from "axios";
import {
    generateBookIllustrationApi,
    getBookIllustrationsApi,
    getProgressApi,
    getTxtCharsetApi,
    updateProgressApi
} from "@/apis";
import { useThemeStore } from "@/store";
import {
    clearBookIllustrationPending,
    createIllustrationRequestId,
    getBookIllustrationPendingRemainingMs,
    getPendingBookIllustration,
    isBookIllustrationMessageForPending,
    markBookIllustrationPending,
    useBookIllustrationSocket
} from "@/composables/useBookIllustrationSocket";
import type { BookIllustrationWsMessage, ImageGenerationVO } from "@/composables/useBookIllustrationSocket";

const props = defineProps<{ bookId: number | string | null }>();

interface BookIllustrationVO {
    description: string;
    url: string;
}

// 状态数据
const totalChunks = ref<string[]>([]);
const totalLines = ref<string[]>([]);
const visibleChunks = ref<string[]>([]);
const chunkSize = 50; // 每块行数
const maxChunks = 3;   // 最多保留几块
const startIndex = ref(0);
const loading = ref(false);
const illustrationModalVisible = ref(false);
const illustrationLoading = ref(false);
const illustrationImageUrl = ref("");
const illustrationModalTitle = ref("AI 配图");
const pendingIllustrationDescription = ref("");
const bookIllustrations = ref<BookIllustrationVO[]>([]);
const modalIllustrations = ref<BookIllustrationVO[]>([]);
const modalIllustrationIndex = ref(0);
let illustrationPendingTimer: ReturnType<typeof setTimeout> | null = null;

// 滚动容器
const scrollbarRef = ref<ScrollbarInst | null>(null);
const readerContentRef = ref<HTMLElement | null>(null);
const currentScrollTop = ref(0);
const message = useMessage();
const themeStore = useThemeStore();
const currentBookId = computed(() => {
    const id = Number(props.bookId);
    return Number.isFinite(id) && id > 0 ? id : null;
});
const isDarkMode = computed(() => themeStore.darkMode);
const readerContainerClass = computed(() =>
    isDarkMode.value
        ? "h-full rounded-xl shadow-md border border-gray-700 bg-[#111827]"
        : "h-full rounded-xl shadow-md border border-[#efe6d4] bg-[#fefcf7]"
);
const hasPreviousIllustration = computed(() => modalIllustrationIndex.value > 0);
const hasNextIllustration = computed(() => modalIllustrationIndex.value < modalIllustrations.value.length - 1);
const illustrationMarkerMap = computed(() => {
    const markers = new Map<number, BookIllustrationVO[]>();
    const lines = totalLines.value;
    if (lines.length === 0 || bookIllustrations.value.length === 0) return markers;

    const normalizedLines = lines.map(normalizeMatchText);
    const seen = new Set<string>();

    bookIllustrations.value.forEach((illustration) => {
        const description = normalizeMatchText(illustration.description);
        const url = illustration.url?.trim();
        if (!description || !url) return;

        const markerKey = `${description}|${url}`;
        if (seen.has(markerKey)) return;
        seen.add(markerKey);

        for (let start = 0; start < normalizedLines.length; start += 1) {
            let candidate = "";
            for (let end = start; end < normalizedLines.length && end < start + 30; end += 1) {
                candidate += normalizedLines[end];
                if (!candidate) continue;

                if (candidate.includes(description)) {
                    const current = markers.get(end) ?? [];
                    current.push(illustration);
                    markers.set(end, current);
                    return;
                }

                if (candidate.length > description.length + 120) break;
            }
        }
    });

    return markers;
});

function normalizeMatchText(value: string | null | undefined): string {
    return (value ?? "").replace(/\s+/g, "");
}

// 判断是否是章节标题（如“第一百二十章”、“第七章 xxx”）
function isChapterTitle(line: string): boolean {
    return /^第[\d零一二三四五六七八九十百千万亿两\s]*章\s?.*$/.test(line.trim());
}

function getLineClass(line: string): string {
    const chapter = isChapterTitle(line);
    if (isDarkMode.value) {
        return chapter
            ? "text-xl font-bold text-center text-gray-100 my-6"
            : "text-[17px] leading-relaxed mb-4 text-gray-300 indent-8";
    }
    return chapter
        ? "text-xl font-bold text-center text-[#2c3e50] my-6"
        : "text-[17px] leading-relaxed mb-4 text-[#3a3a3a] indent-8";
}

function getGlobalLineIndex(chunkIndex: number, lineIndex: number): number {
    return (startIndex.value + chunkIndex) * chunkSize + lineIndex;
}

function getLineIllustrations(lineIndex: number): BookIllustrationVO[] {
    return illustrationMarkerMap.value.get(lineIndex) ?? [];
}

function hasLineIllustration(lineIndex: number): boolean {
    return getLineIllustrations(lineIndex).length > 0;
}

function setModalIllustrations(illustrations: BookIllustrationVO[], index = 0): void {
    const validIllustrations = illustrations.filter((illustration) => illustration?.url?.trim());
    if (validIllustrations.length === 0) {
        modalIllustrations.value = [];
        modalIllustrationIndex.value = 0;
        illustrationImageUrl.value = "";
        return;
    }

    const safeIndex = Math.min(Math.max(index, 0), validIllustrations.length - 1);
    modalIllustrations.value = validIllustrations;
    modalIllustrationIndex.value = safeIndex;
    illustrationImageUrl.value = validIllustrations[safeIndex].url;
}

function openExistingIllustrations(illustrations: BookIllustrationVO[]): void {
    if (illustrations.length === 0) return;
    illustrationModalTitle.value = "已生成配图";
    setModalIllustrations(illustrations);
    illustrationLoading.value = false;
    illustrationModalVisible.value = true;
}

function closeIllustrationModal(): void {
    if (illustrationLoading.value) {
        return;
    }
    illustrationModalVisible.value = false;
}

function showIllustrationGenerating(description: string): void {
    pendingIllustrationDescription.value = description;
    illustrationModalVisible.value = true;
    illustrationModalTitle.value = "AI 配图";
    illustrationLoading.value = true;
    illustrationImageUrl.value = "";
    modalIllustrations.value = [];
    modalIllustrationIndex.value = 0;
}

function appendGeneratedIllustration(description: string, url: string): void {
    const exists = bookIllustrations.value.some((illustration) => {
        return normalizeMatchText(illustration.description) === normalizeMatchText(description) && illustration.url === url;
    });
    if (!exists) {
        bookIllustrations.value = [
            ...bookIllustrations.value,
            {
                description,
                url
            }
        ];
    }
}

function completeIllustrationSuccess(bookId: number, result: ImageGenerationVO | null): void {
    const pending = getPendingBookIllustration(bookId);
    const description = pending?.description || pendingIllustrationDescription.value;
    const url = result?.url || "";
    clearIllustrationPendingTimer();
    clearBookIllustrationPending(bookId);
    illustrationLoading.value = false;
    pendingIllustrationDescription.value = "";

    if (url) {
        const modalDescription = description || "AI 配图";
        setModalIllustrations([{ description: modalDescription, url }]);
        if (description) {
            appendGeneratedIllustration(description, url);
        } else {
            loadIllustrations(bookId);
        }
        illustrationModalVisible.value = true;
        return;
    }

    loadIllustrations(bookId);
}

function completeIllustrationFailed(bookId: number): void {
    clearIllustrationPendingTimer();
    clearBookIllustrationPending(bookId);
    pendingIllustrationDescription.value = "";
    illustrationLoading.value = false;
    message.error("配图生成失败");
}

function clearIllustrationPendingTimer(): void {
    if (illustrationPendingTimer) {
        clearTimeout(illustrationPendingTimer);
        illustrationPendingTimer = null;
    }
}

function scheduleIllustrationPendingTimeout(bookId: number): boolean {
    clearIllustrationPendingTimer();
    const pending = getPendingBookIllustration(bookId);
    if (!pending) {
        return false;
    }
    const remainingMs = getBookIllustrationPendingRemainingMs(pending);
    if (remainingMs <= 0) {
        completeIllustrationFailed(bookId);
        return false;
    }
    illustrationPendingTimer = setTimeout(() => {
        if (getPendingBookIllustration(bookId)?.requestId === pending.requestId) {
            completeIllustrationFailed(bookId);
        }
    }, remainingMs);
    return true;
}

function restorePendingIllustration(bookId: number): void {
    const pending = getPendingBookIllustration(bookId);
    if (!pending) {
        return;
    }
    if (!scheduleIllustrationPendingTimeout(bookId)) {
        return;
    }
    illustrationModalVisible.value = false;
    nextTick(() => {
        showIllustrationGenerating(pending.description);
    });
}

function handleBookIllustrationMessage(payload: BookIllustrationWsMessage): void {
    const bookId = currentBookId.value;
    if (!bookId || payload.bookId !== bookId) {
        return;
    }
    if (!isBookIllustrationMessageForPending(payload)) {
        return;
    }
    if (payload.status === "GENERATING") {
        const pending = getPendingBookIllustration(bookId);
        showIllustrationGenerating(pending?.description || pendingIllustrationDescription.value);
        return;
    }
    if (payload.status === "SUCCESS") {
        completeIllustrationSuccess(bookId, payload.result);
        return;
    }
    completeIllustrationFailed(bookId);
}

useBookIllustrationSocket(handleBookIllustrationMessage);

function showPreviousIllustration(): void {
    if (!hasPreviousIllustration.value) return;
    setModalIllustrations(modalIllustrations.value, modalIllustrationIndex.value - 1);
}

function showNextIllustration(): void {
    if (!hasNextIllustration.value) return;
    setModalIllustrations(modalIllustrations.value, modalIllustrationIndex.value + 1);
}

function getSelectedReaderText(): string {
    const readerEl = readerContentRef.value;
    const selection = window.getSelection();
    if (!readerEl || !selection || selection.rangeCount === 0 || selection.isCollapsed) return "";

    const selectedParts: string[] = [];
    for (let index = 0; index < selection.rangeCount; index += 1) {
        const range = selection.getRangeAt(index);
        if (!range.intersectsNode(readerEl)) continue;

        const selectedText = range.toString().trim();
        if (selectedText) selectedParts.push(selectedText);
    }

    return selectedParts.join("\n").trim();
}

async function handleIllustrationClick(): Promise<void> {
    const bookId = currentBookId.value;
    if (!bookId) {
        message.warning("未提供有效书籍 ID");
        return;
    }

    const description = getSelectedReaderText();
    if (!description) {
        message.warning("请选中文本");
        return;
    }

    const requestId = createIllustrationRequestId();
    markBookIllustrationPending(bookId, requestId, description);
    scheduleIllustrationPendingTimeout(bookId);
    showIllustrationGenerating(description);

    try {
        const result = await generateBookIllustrationApi({
            bookId,
            requestId,
            description
        }) as ImageGenerationVO;
        const url = result?.url;
        if (!url) {
            message.warning("未获取到生成图片");
            return;
        }
        completeIllustrationSuccess(bookId, result);
    } catch (error) {
        console.error(error);
        if (!getPendingBookIllustration(bookId) && illustrationLoading.value) {
            illustrationLoading.value = false;
            message.error("配图生成失败");
        }
    }
}

function loadIllustrations(bookId: number): void {
    bookIllustrations.value = [];
    getBookIllustrationsApi({ bookId })
        .then((res: BookIllustrationVO[]) => {
            bookIllustrations.value = Array.isArray(res) ? res : [];
            const pending = getPendingBookIllustration(bookId);
            const generated = pending
                ? bookIllustrations.value.find((illustration) => normalizeMatchText(illustration.description) === normalizeMatchText(pending.description) && illustration.url?.trim())
                : null;
            if (pending && generated?.url) {
                completeIllustrationSuccess(bookId, {
                    model: "",
                    responseFormat: "",
                    url: generated.url
                });
            }
        })
        .catch((error: unknown) => {
            console.error(error);
            bookIllustrations.value = [];
        });
}

// 加载小说文本
// 加载小说文本（使用 .then/.catch）
function loadBook() {
    const bookId = currentBookId.value;
    if (!bookId) {
        message.warning("未提供有效书籍 ID");
        return;
    }

    loading.value = true;
    totalChunks.value = [];
    totalLines.value = [];
    visibleChunks.value = [];
    startIndex.value = 0;
    loadIllustrations(bookId);
    restorePendingIllustration(bookId);

    const baseURL = import.meta.env.VITE_APP_INTERFACE_URL;

    let restoredProgress = 0;
    let restoredScroll = 0;

    // 第 0 步：先请求后端保存的进度（如果有）
    getProgressApi({ bookId, mediaType: "TXT" })
        .then((res: { progress: number; subProgress: number }) => {
            restoredProgress = res?.progress ?? 0;
            restoredScroll = res?.subProgress ?? 0;
        })
        .catch(() => {
            // 若获取失败，则默认从头开始
            restoredProgress = 0;
            restoredScroll = 0;
        })

        // 第一步：获取编码
        .then(() => getTxtCharsetApi({ bookId }))
        .then((charsetRes: string) => {
            const charset = charsetRes || "utf-8";

            // 第二步：获取文件 blob
            return axios.get(baseURL + "book/file/txt", {
                params: { bookId },
                responseType: "blob",
                headers: {
                    Authorization: `Bearer ${localStorage.getItem("token") || ""}`,
                },
            }).then(fileRes => {
                return { blob: fileRes.data, charset };
            });
        })

        // 第三步：Blob -> Text
        .then(({ blob, charset }: { blob: Blob; charset: string }) => {
            return blob.arrayBuffer().then((buffer: any) => {
                const decoder = new TextDecoder(charset);
                return decoder.decode(buffer);
            });
        })

        // 第四步：分块
        .then((text: any) => {
            const lines = text.split("\n");
            totalLines.value = lines;

            for (let i = 0; i < lines.length; i += chunkSize) {
                totalChunks.value.push(lines.slice(i, i + chunkSize).join("\n"));
            }

            // 确保恢复的进度不越界
            const maxStart = Math.max(0, totalChunks.value.length - maxChunks);
            startIndex.value = Math.min(restoredProgress, maxStart);

            visibleChunks.value = totalChunks.value.slice(
                startIndex.value,
                startIndex.value + maxChunks
            );

            return nextTick();
        })

        // 第五步：滚动到之前的位置
        .then(() => {
            currentScrollTop.value = restoredScroll;
            scrollbarRef.value?.scrollTo({ top: restoredScroll, left: 0 });
        })

        // 错误处理
        .catch((e: any) => {
            console.error(e);
            message.error("加载失败");
        })

        // 结束 loading
        .finally(() => {
            loading.value = false;
        });
}



// 滚动监听
function handleScroll(event: Event) {
    const el = event.target as HTMLElement | null;
    if (!el) return;

    currentScrollTop.value = el.scrollTop;
    const threshold = 100;
    const scrollBottom = el.scrollHeight - el.scrollTop - el.clientHeight;

    // 向下滚动加载
    if (scrollBottom < threshold) {
        const nextStart = startIndex.value + 1;
        if (nextStart + maxChunks <= totalChunks.value.length) {
            startIndex.value = nextStart;
            visibleChunks.value = totalChunks.value.slice(startIndex.value, startIndex.value + maxChunks);
            const nextScrollTop = Math.max(0, el.scrollTop - 100);
            currentScrollTop.value = nextScrollTop;
            scrollbarRef.value?.scrollTo({ top: nextScrollTop, left: 0 });

            saveProgress(); // ✅ 主动保存当前进度
        }
    }

    // 向上滚动加载
    if (el.scrollTop < threshold) {
        const prevStart = startIndex.value - 1;
        if (prevStart >= 0) {
            startIndex.value = prevStart;
            visibleChunks.value = totalChunks.value.slice(startIndex.value, startIndex.value + maxChunks);
            const nextScrollTop = el.scrollTop + 100;
            currentScrollTop.value = nextScrollTop;
            scrollbarRef.value?.scrollTo({ top: nextScrollTop, left: 0 });

            saveProgress(); // ✅ 主动保存当前进度
        }
    }
}

// 滚动置顶
function scrollToTop() {
    currentScrollTop.value = 0;
    scrollbarRef.value?.scrollTo({ top: 0, left: 0 });
}

// 自动监听 bookId 变化
watch(
    () => props.bookId,
    (newId) => {
        if (newId != null) loadBook();
    },
    { immediate: true }
);

// 保存进度
function saveProgress() {
    const bookId = currentBookId.value;
    if (!bookId) return;
    const scrollTop = currentScrollTop.value;

    updateProgressApi({
        mediaId: bookId,
        progress: startIndex.value,
        mediaType: "TXT",
        subProgress: scrollTop
    });
}

// 页面刷新、关闭前
window.addEventListener("beforeunload", saveProgress);
onMounted(() => {
    const bookId = currentBookId.value;
    if (bookId) {
        restorePendingIllustration(bookId);
    }
});

onBeforeUnmount(() => {
    clearIllustrationPendingTimer();
    saveProgress();
    window.removeEventListener("beforeunload", saveProgress);
});
</script>

<style scoped>
.txt-viewer-page {
    position: relative;
}

.txt-reader-content {
    position: relative;
    min-height: 100%;
}

.txt-reader-line {
    position: relative;
}

.txt-line-illustration-marker {
    margin-left: 8px;
    vertical-align: -5px;
}

.summary-button,
.txt-illustration-button {
    position: sticky;
    top: 12px;
    float: right;
    right: 12px;
    z-index: 4;
    margin: 0 0 12px 12px;
    box-shadow: 0 8px 20px rgba(0, 0, 0, 0.22);
    color: #ffffff;
}

.txt-illustration-result {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 260px;
    width: 100%;
}

.txt-illustration-result img {
    display: block;
    max-width: 100%;
    max-height: min(68vh, 720px);
    border-radius: 10px;
    object-fit: contain;
    box-shadow: 0 18px 48px rgba(0, 0, 0, 0.34);
}

.txt-illustration-nav-button {
    position: absolute;
    top: 50%;
    z-index: 2;
    transform: translateY(-50%);
}

.txt-illustration-nav-button--prev {
    left: 14px;
}

.txt-illustration-nav-button--next {
    right: 14px;
}

.txt-illustration-status {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    min-height: 260px;
    gap: 8px;
    text-align: center;
}

.txt-illustration-status-title {
    color: var(--mc-text);
    font-size: 15px;
    font-weight: 700;
}

.txt-illustration-status-desc {
    color: var(--mc-text-secondary);
    font-size: 13px;
}

.reader-spin {
    display: block;
    height: 100%;
}

.reader-spin :deep(.n-spin-container) {
    height: 100%;
}

.reader-spin :deep(.n-spin-content) {
    height: 100%;
}

.txt-viewer-page :deep(.txt-illustration-action.n-button) {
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

.txt-viewer-page :deep(.txt-illustration-action.n-button--primary-type) {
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

.txt-viewer-page :deep(.txt-illustration-action.n-button:hover:not(.n-button--disabled)) {
    transform: translateY(-1px);
}

.txt-viewer-page :deep(.txt-illustration-action.n-button:active:not(.n-button--disabled)) {
    transform: translateY(0) scale(0.98);
}

.txt-viewer-page :deep(.txt-illustration-action.n-button--circle) {
    --n-border-radius: 999px !important;
}
</style>

<style>
.picture-modal {
    width: min(720px, calc(100% - 32px)) !important;
}

.picture-modal-wrap .n-modal-mask {
    background-color: rgba(0, 0, 0, 0.55) !important;
}

.picture-modal {
    position: relative;
    width: min(720px, 92vw) !important;
    --n-border-radius: 14px !important;
    --n-color: var(--mc-panel-bg) !important;
    --n-color-modal: var(--mc-panel-bg) !important;
    --n-color-popover: var(--mc-panel-bg) !important;
    --n-border-color: var(--mc-border-strong) !important;
    --n-text-color: var(--mc-text) !important;
    --n-title-text-color: var(--mc-text) !important;
    --n-title-font-weight: 600 !important;
    border: 1px solid var(--mc-border-strong) !important;
    box-shadow:
        var(--mc-highlight),
        inset 0 0 60px rgba(56, 189, 248, 0.03),
        0 24px 80px rgba(0, 0, 0, 0.5) !important;
    backdrop-filter: blur(28px) saturate(1.3);
}

.picture-modal::before {
    content: "";
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background: radial-gradient(circle at 30% 10%, var(--mc-accent-soft), transparent 50%);
    pointer-events: none;
}

.picture-modal .n-card-header {
    border-bottom: 1px solid var(--mc-border) !important;
    padding-bottom: 14px !important;
}

.picture-modal .n-base-close {
    color: var(--mc-text-secondary) !important;
    border-radius: 5px;
}

.picture-modal .n-base-close::before,
.picture-modal .n-base-close:focus::before,
.picture-modal .n-base-close:active::before {
    background: transparent !important;
}

.picture-modal .n-base-close:hover {
    color: var(--mc-accent) !important;
}

.picture-modal .n-base-close:hover::before {
    background: var(--mc-accent-soft) !important;
}

.picture-modal .n-button {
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
    min-width: 82px;
    box-shadow: var(--mc-highlight), 0 10px 22px rgba(15, 23, 42, 0.08);
    transition: transform 0.18s ease, box-shadow 0.18s ease;
}

.picture-modal .n-button--primary-type {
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

.picture-modal .n-button:hover:not(.n-button--disabled) {
    transform: translateY(-1px);
}

.picture-modal .n-button:active:not(.n-button--disabled) {
    transform: translateY(0) scale(0.98);
}

.picture-modal .txt-illustration-nav-button.n-button {
    width: 42px !important;
    min-width: 42px !important;
    height: 42px !important;
    padding: 0 !important;
    opacity: 0.94;
    box-shadow: 0 16px 34px rgba(15, 23, 42, 0.3), var(--mc-highlight);
}

.picture-modal .txt-illustration-nav-button.n-button:hover:not(.n-button--disabled) {
    transform: translateY(-50%) translateY(-1px);
}

.picture-modal .txt-illustration-nav-button.n-button:active:not(.n-button--disabled) {
    transform: translateY(-50%) scale(0.96);
}

.picture-modal .txt-illustration-nav-button.n-button--disabled {
    opacity: 0.38;
    box-shadow: var(--mc-highlight);
}

.txt-illustration-modal .n-spin-container,
.txt-illustration-modal .n-spin-content {
    min-height: 260px;
}
</style>
