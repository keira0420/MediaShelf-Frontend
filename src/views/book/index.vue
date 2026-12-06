<script setup lang="ts">
import { onMounted, ref, watch, computed, onUnmounted } from "vue";
import { useRouter } from "vue-router";
import { pageBookApi, getSummaryApi, getFileTypesApi } from "@/apis";
import { Icon } from "@iconify/vue";
import { useThemeStore } from "@/store";
import { useBasicLayout } from "@/composables";
import MarkdownIt from 'markdown-it';
import { BookSummaryWsMessage, SummaryStatus, useBookSummarySocket } from "@/composables/useBookSummarySocket";

const theme = useThemeStore();
const { isMobile } = useBasicLayout();
const bottomNavHeight = 60;
const pageMinHeight = computed(() => {
    if (isMobile.value) {
        return `calc(100dvh - ${theme.header.height + bottomNavHeight}px)`;
    }

    return `calc(100vh - ${theme.header.height + theme.tab.height}px)`;
});

interface SummaryVO {
    status: SummaryStatus;
    result: string | null;
}

const md = new MarkdownIt();
// 抽屉显示控制
const drawerVisible = ref(false);
const drawerContent = ref("");
const drawerHtml = computed(() => md.render(drawerContent.value));
const activeSummaryBookId = ref<number | null>(null);
const summaryStatus = ref<SummaryStatus | null>(null);
const summaryRequesting = ref(false);
const summaryRequestingBookId = ref<number | null>(null);
const summaryLoading = computed(() => summaryRequesting.value || summaryStatus.value === "GENERATING");
let summaryRequestSeq = 0;

function applySummaryState(summary: { status: SummaryStatus; result: string | null }) {
    summaryStatus.value = summary.status;
    if (summary.status === "SUCCESS") {
        drawerContent.value = summary.result || "";
        return;
    }
    drawerContent.value = "";
}

async function fetchSummarySnapshot(bookId: number) {
    if (summaryRequestingBookId.value === bookId) {
        return;
    }

    const requestId = ++summaryRequestSeq;
    summaryRequesting.value = true;
    summaryRequestingBookId.value = bookId;

    try {
        const summary = await getSummaryApi({ bookId: bookId }) as SummaryVO;
        if (requestId !== summaryRequestSeq || activeSummaryBookId.value !== bookId) {
            return;
        }
        applySummaryState(summary);
    } catch (error) {
        if (requestId !== summaryRequestSeq || activeSummaryBookId.value !== bookId) {
            return;
        }
        summaryStatus.value = "FAILED";
        drawerContent.value = "";
    } finally {
        if (requestId === summaryRequestSeq) {
            summaryRequesting.value = false;
            summaryRequestingBookId.value = null;
        }
    }
}

function retrySummary() {
    if (activeSummaryBookId.value == null) {
        return;
    }
    summaryStatus.value = "GENERATING";
    drawerContent.value = "";
    fetchSummarySnapshot(activeSummaryBookId.value);
}

function handleSummaryWsMessage(message: BookSummaryWsMessage) {
    if (!drawerVisible.value || activeSummaryBookId.value == null) {
        return;
    }
    if (message.bookId !== activeSummaryBookId.value) {
        return;
    }
    summaryRequestSeq += 1;
    summaryRequesting.value = false;
    summaryRequestingBookId.value = null;
    applySummaryState({
        status: message.status,
        result: message.result
    });
}

function handleSummarySocketOpen(isReconnect: boolean) {
    if (!isReconnect || !drawerVisible.value || activeSummaryBookId.value == null) {
        return;
    }
    fetchSummarySnapshot(activeSummaryBookId.value);
}

useBookSummarySocket(handleSummaryWsMessage, handleSummarySocketOpen);

// 触发抽屉
const handleBookFloatClick = (bookId: number) => {
    drawerVisible.value = true;
    activeSummaryBookId.value = bookId;
    summaryStatus.value = "GENERATING";
    drawerContent.value = "";
    fetchSummarySnapshot(bookId);
};
const books = ref<any[]>([]);
const currentPage = ref(1);
const pageInput = ref("1");
const pageSize = ref(12);
const totalItems = ref(0);
const loading = ref(false);
const searchQuery = ref(""); // 搜索输入框的值
const router = useRouter();

// 记录悬浮状态
const hoveredTag = ref("");

// 计算 `hover` 颜色（基于主题色）
const isTagHovered = (value: string) => hoveredTag.value === value;

// 获取分页数据
const fetchBooks = () => {
    loading.value = true;
    pageBookApi({
        page: currentPage.value,
        pageSize: pageSize.value,
        query: searchQuery.value.trim() // 发送搜索关键词
    })
        .then((res: any) => {
            books.value = res.records;
            totalItems.value = res.total;
        })
        .finally(() => {
            loading.value = false;
        });
};

const totalPages = computed(() => Math.max(1, Math.ceil(totalItems.value / pageSize.value)));
const canPrevPage = computed(() => currentPage.value > 1);
const canNextPage = computed(() => currentPage.value < totalPages.value);

// 监听分页变化
const handlePageChange = (page: number) => {
    currentPage.value = Math.min(Math.max(1, page), totalPages.value);
    fetchBooks();
};

const handlePageInputSubmit = () => {
    const page = Number.parseInt(pageInput.value, 10);
    if (!Number.isFinite(page)) {
        pageInput.value = String(currentPage.value);
        return;
    }
    handlePageChange(page);
};

watch(currentPage, (page) => {
    pageInput.value = String(page);
});

// 监听搜索输入，延迟 500ms 触发请求（防抖）
watch(searchQuery, () => {
    currentPage.value = 1; // 搜索时重置到第一页
    fetchBooks();
}, { debounce: 500 });

onMounted(fetchBooks);

// 清空搜索框
const clearSearch = () => {
    searchQuery.value = "";
    fetchBooks();
};

// 点击 `n-tag` 触发搜索
const searchByTag = (value: string) => {
    if (searchQuery.value !== value) {
        searchQuery.value = value; // 更新搜索内容
        currentPage.value = 1; // 搜索时回到第一页
        fetchBooks();
    }
};

// 处理鼠标悬浮事件
const handleMouseEnter = (value: string) => {
    hoveredTag.value = value; // 记录悬浮的 tag
};

const handleMouseLeave = () => {
    hoveredTag.value = ""; // 悬浮结束
};
// 响应式宽度变量
const drawerWidth = ref("30vw");

// 屏幕大小变化时动态调整宽度
const updateDrawerWidth = () => {
    const w = window.innerWidth;
    if (w < 640) {
        drawerWidth.value = "100vw"; // 手机
    } else if (w < 1024) {
        drawerWidth.value = "60vw"; // 平板
    } else {
        drawerWidth.value = "30vw"; // 桌面
    }
};

onMounted(() => {
    updateDrawerWidth(); // 初始设置
    window.addEventListener("resize", updateDrawerWidth);
    document.addEventListener("click", handleDocumentClickToCloseDrawer, true);
});

onUnmounted(() => {
    window.removeEventListener("resize", updateDrawerWidth);
    document.removeEventListener("click", handleDocumentClickToCloseDrawer, true);
    if (summaryCloseTimer) {
        clearTimeout(summaryCloseTimer);
        summaryCloseTimer = null;
    }
});
const bookHovered = ref<number | null>(null);
const handleBookHover = (bookId: number) => {
    bookHovered.value = bookId;
}
const clearBookHover = () => {
    bookHovered.value = null;
}

let summaryCloseTimer: ReturnType<typeof setTimeout> | null = null;

function resetSummaryState() {
    activeSummaryBookId.value = null;
    summaryStatus.value = null;
    drawerContent.value = "";
    summaryRequesting.value = false;
    summaryRequestingBookId.value = null;
    summaryRequestSeq += 1;
}

watch(drawerVisible, (visible) => {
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


// 当前打开抽屉的书籍 ID
const activeDrawerBookId = ref<number | null>(null);
// 抽屉关闭动画期间仍需保留 overflow:hidden 的书籍 ID
const closingDrawerBookId = ref<number | null>(null);
let drawerCloseTimer: ReturnType<typeof setTimeout> | null = null;
// 每本书的文件格式缓存
const bookFilesMap = ref<Record<number, string[]>>({});

const closeActiveBookDrawer = () => {
    activeDrawerBookId.value = null;
};

// 抽屉开关时的回调：关闭期间触发后短暂保留 overflow:hidden
// n-drawer 默认过渡约 300ms，给 350ms 余量
function handleFileDrawerShowChange(bookId: number, show: boolean): void {
    if (show) {
        if (drawerCloseTimer) {
            clearTimeout(drawerCloseTimer);
            drawerCloseTimer = null;
        }
        closingDrawerBookId.value = null;
        return;
    }
    if (closingDrawerBookId.value === bookId) {
        return;
    }
    closingDrawerBookId.value = bookId;
    if (drawerCloseTimer) {
        clearTimeout(drawerCloseTimer);
    }
    drawerCloseTimer = setTimeout(() => {
        closingDrawerBookId.value = null;
        drawerCloseTimer = null;
    }, 350);
}

const handleDocumentClickToCloseDrawer = (event: MouseEvent) => {
    if (activeDrawerBookId.value === null) {
        return;
    }

    const target = event.target instanceof Element ? event.target : null;
    if (!target) {
        return;
    }

    if (target.closest(".n-drawer-mask")) {
        closeActiveBookDrawer();
        return;
    }

    const anchor = document.getElementById(`drawer-anchor-${activeDrawerBookId.value}`);
    if (anchor && anchor.contains(target)) {
        return;
    }

    closeActiveBookDrawer();
};

const toggleBookDrawer = async (bookId: number) => {
    console.log(activeDrawerBookId.value)

    if (activeDrawerBookId.value === bookId) {
        activeDrawerBookId.value = null; // 再次点击关闭
    } else {
        activeDrawerBookId.value = bookId;
        getFileTypesApi({ bookId: bookId }).then((res: any) => {
            bookFilesMap.value[bookId] = res;
        })

    }
};

const goToFilePage = (bookId: number, type: string) => {
    router.push(`/book-detail/${bookId}/${type.toLowerCase()}`);
};
</script>

<template>
    <div class="book-page-root">
        <n-scrollbar class="book-page-scroll">
            <div class="book-page" :class="{ 'book-page--dark': theme.darkMode }" :style="{ minHeight: pageMinHeight }">
                <section class="book-shell">
                    <header class="book-topbar mc-glass">
                        <div class="book-topbar-left">
                            <div class="book-meta">
                                <span>{{ totalItems }} 册藏书</span>
                                <span v-if="searchQuery">检索：{{ searchQuery }}</span>
                            </div>
                        </div>
                        <div class="book-topbar-right">
                            <n-input v-model:value="searchQuery" placeholder="输入书名、作者或出版社搜索" clearable class="book-search" @keyup.enter="fetchBooks">
                                <template #prefix>
                                    <Icon icon="material-symbols:search-insights-rounded" />
                                </template>
                            </n-input>
                            <n-button type="primary" @click="fetchBooks">搜索</n-button>
                            <n-button quaternary @click="clearSearch">清空</n-button>
                        </div>
                    </header>

                    <n-spin :show="loading" class="book-content-spin">
                        <template v-if="books.length > 0">
                            <div class="book-grid">
                                <div v-for="book in books" :key="book.id" class="book-drawer-anchor" :class="{ 'book-drawer-anchor--active': activeDrawerBookId === book.id || closingDrawerBookId === book.id }" :id="'drawer-anchor-' + book.id" @mouseenter="handleBookHover(book.id)" @mouseleave="clearBookHover">
                                    <n-card class="book-card" hoverable @click="toggleBookDrawer(book.id)">
                                        <template #cover>
                                            <div class="book-cover-wrap">
                                                <img :src="book.thumb" :alt="book.bookName" class="book-cover" />
                                            </div>
                                        </template>

                                        <n-button type="primary" circle size="large" class="summary-button" :title="'AI 总结'" @click.stop="handleBookFloatClick(book.id)" v-show="isMobile || bookHovered === book.id">
                                            <Icon icon="mdi:brain-freeze-outline" :width="24" :height="24" />
                                        </n-button>

                                        <h2 class="book-title">{{ book.bookName }}</h2>

                                        <n-tag class="book-tag" :class="{ 'book-tag--active': isTagHovered(book.authorName) }" round type="success" @click.stop="searchByTag(book.authorName)" @mouseover="handleMouseEnter(book.authorName)" @mouseleave="handleMouseLeave" :title="'点击搜索作者: ' + book.authorName">
                                            {{ book.authorName }}
                                        </n-tag>
                                        <p class="book-tag-spacer" />
                                        <n-tag class="book-tag" :class="{ 'book-tag--active': isTagHovered(book.publisherName) }" round type="info" @click.stop="searchByTag(book.publisherName)" @mouseover="handleMouseEnter(book.publisherName)" @mouseleave="handleMouseLeave" :title="'点击搜索出版社: ' + book.publisherName">
                                            {{ book.publisherName }}
                                        </n-tag>
                                    </n-card>

                                    <n-drawer :show="activeDrawerBookId === book.id" :to="'#drawer-anchor-' + book.id" placement="bottom" :height="120" :trap-focus="false" :block-scroll="false" :show-mask="true" class="book-file-drawer" @update:show="(v: boolean) => handleFileDrawerShowChange(book.id, v)">
                                        <n-drawer-content :title="'文件格式'">
                                            <div class="book-file-list">
                                                <n-button v-for="type in bookFilesMap[book.id] || []" :key="type" type="info" size="small" @click.stop="goToFilePage(book.id, type)">
                                                    {{ type }}
                                                </n-button>
                                                <span v-if="(bookFilesMap[book.id] || []).length === 0" class="book-file-empty">
                                                    <Icon icon="material-symbols:folder-off-outline-rounded" :width="16" :height="16" />
                                                    无可用格式
                                                </span>
                                            </div>
                                        </n-drawer-content>
                                    </n-drawer>
                                </div>
                            </div>
                        </template>

                        <n-empty v-else description="暂无书籍资源" class="mt-5vh">
                            <template #extra>
                                <n-button @click="fetchBooks">重新加载</n-button>
                            </template>
                        </n-empty>
                    </n-spin>

                    <div class="book-pagination" v-if="totalItems > 0">
                        <button class="book-pager-btn" type="button" :disabled="!canPrevPage" @click="handlePageChange(currentPage - 1)">
                            <Icon icon="material-symbols:chevron-left-rounded" :width="18" :height="18" />
                        </button>
                        <span class="book-pager-info">
                            <input v-model="pageInput" class="book-pager-input" type="number" min="1" :max="totalPages" @keyup.enter="handlePageInputSubmit" @blur="handlePageInputSubmit" />
                            <span class="book-pager-total">/ {{ totalPages }}</span>
                        </span>
                        <button class="book-pager-btn" type="button" :disabled="!canNextPage" @click="handlePageChange(currentPage + 1)">
                            <Icon icon="material-symbols:chevron-right-rounded" :width="18" :height="18" />
                        </button>
                    </div>

                    <n-drawer v-model:show="drawerVisible" :width="drawerWidth" placement="right" :mask-closable="true" resizable class="book-summary-drawer mc-summary-drawer">
                        <n-drawer-content closable>
                            <template #header>
                                <div class="mc-summary-header">
                                    <div class="mc-summary-emblem">
                                        <Icon icon="material-symbols:auto-awesome-outline-rounded" :width="20" :height="20" />
                                    </div>
                                    <div class="min-w-0">
                                        <div class="mc-summary-title">书籍 AI 总结</div>
                                        <div class="mc-summary-subtitle">智能提炼的剧情与核心观点速览</div>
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

                                <div v-else-if="summaryStatus === 'SUCCESS' && drawerContent" class="mc-summary-content markdown-body summary-markdown" v-html="drawerHtml"></div>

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
.book-page-root {
    width: 100%;
    height: 100%;
    min-height: 0;
}

.book-page-scroll {
    width: 100%;
    height: 100%;
}

.book-page {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    color: var(--mc-text);
}

.book-shell {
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

.book-shell::before {
    content: "";
    position: absolute;
    inset: 0;
    z-index: 0;
    pointer-events: none;
    background:
        radial-gradient(circle at 18% 22%, var(--mc-card-bg), transparent 45%),
        linear-gradient(180deg, rgba(6, 10, 20, 0.08), rgba(6, 10, 20, 0.18));
}

.book-shell>* {
    position: relative;
    z-index: 1;
}

.book-content-spin {
    flex: 1 1 auto;
    min-height: 0;
}

.book-content-spin :deep(.n-spin-container),
.book-content-spin :deep(.n-spin-content) {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-height: 0;
}

.book-content-spin :deep(.n-empty) {
    flex: 1 1 auto;
    justify-content: center;
}

/* 顶部工具栏 */
.book-topbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 16px;
    flex-shrink: 0;
}

.book-topbar-left,
.book-topbar-right {
    display: flex;
    align-items: center;
    gap: 12px;
}

.book-topbar-left {
    flex: 1 1 240px;
    min-width: 0;
}

.book-topbar-right {
    flex: 1 1 420px;
    min-width: 0;
    justify-content: flex-end;
}

.book-search {
    width: min(420px, 100%);
    flex: 1 1 260px;
}

.book-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    color: var(--mc-text-secondary);
    font-size: 12px;
}

/* 卡片网格 */
.book-grid {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 24px;
}

.book-drawer-anchor {
    position: relative;
    height: 100%;
}

.book-drawer-anchor--active {
    overflow: hidden;
    border-radius: 12px;
}

.book-card {
    position: relative;
    cursor: pointer;
    overflow: hidden;
    border: 1px solid transparent;
    border-radius: 12px;
    transition: transform 0.2s ease, box-shadow 0.2s ease, background-color 0.2s ease, border-color 0.2s ease;
    transform-origin: center;
}

.book-card:hover {
    transform: scale(1.02);
    box-shadow: 0 10px 24px rgba(15, 23, 42, 0.16);
    background-color: var(--mc-card-bg-hover);
    border-color: var(--mc-border-active);
}

.book-card:active {
    transform: scale(0.995);
}

.book-cover-wrap {
    position: relative;
    width: 100%;
    aspect-ratio: 3 / 4;
    overflow: hidden;
}

.book-cover {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
    transition: transform 0.4s ease;
}

.book-card:hover .book-cover {
    transform: scale(1.06);
}

.summary-button {
    position: absolute;
    top: 8px;
    right: 8px;
    z-index: 3;
    box-shadow: 0 8px 20px rgba(0, 0, 0, 0.22);
    color: #ffffff;
}

.book-summary-spinner,
.mc-summary-spinner {
    animation: book-spin 1s linear infinite;
}

@keyframes book-spin {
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

.book-title {
    margin: 12px 0 0;
    color: var(--mc-text);
    font-size: 18px;
    font-weight: 600;
    line-height: 1.4;
    min-height: 2.8em;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    word-break: break-word;
}

.book-tag {
    margin-top: 8px;
    cursor: pointer;
    transition: transform 0.2s ease, background 0.2s ease, border-color 0.2s ease, color 0.2s ease;
}

.book-tag-spacer {
    margin: 0;
    padding: 0;
    height: 0;
}

.book-tag {
    cursor: pointer;
    transition: transform 0.2s ease, background 0.2s ease, border-color 0.2s ease;
}

.book-tag:hover,
.book-tag--active {
    transform: translateY(-1px);
    box-shadow: var(--mc-shadow);
}

/* 文件格式抽屉内容 */
.book-file-list {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
}

.book-file-empty {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--mc-text-muted);
    font-size: 13px;
}

/* 分页 */
.book-pagination {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    justify-content: center;
    gap: 6px;
    width: fit-content;
    margin: 8px auto 0;
    padding-top: 4px;
}

.book-pager-btn {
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

.book-pager-btn:hover:not(:disabled) {
    background: var(--mc-accent-soft);
    border-color: var(--mc-border-active);
    color: var(--mc-text);
    transform: scale(1.05);
}

.book-pager-btn:active:not(:disabled) {
    transform: scale(0.96);
}

.book-pager-btn:disabled {
    cursor: not-allowed;
    opacity: 0.38;
}

.book-pager-info {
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

.book-pager-input {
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

.book-pager-input:focus {
    background: var(--mc-accent-soft);
    border-color: var(--mc-border-active);
}

.book-pager-input::-webkit-outer-spin-button,
.book-pager-input::-webkit-inner-spin-button {
    margin: 0;
    appearance: none;
}

.book-pager-total {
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
    .book-grid {
        grid-template-columns: repeat(4, minmax(0, 1fr));
    }
}

@media (max-width: 1024px) {
    .book-shell {
        padding: 10px;
        gap: 10px;
    }

    .book-grid {
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 16px;
    }
}

@media (max-width: 820px) {
    .book-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }
}

@media (max-width: 640px) {
    .book-grid {
        grid-template-columns: 1fr;
        gap: 14px;
    }

    .book-title {
        font-size: 16px;
    }
}
</style>

<style>
.book-page .n-input {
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

.book-page .n-input .n-input__input-el {
    color: var(--mc-text);
}

.book-page .n-input .n-input__prefix {
    color: var(--mc-text-muted);
}

.book-page .n-input--focus .n-input__prefix {
    color: var(--mc-accent);
}

.book-page .n-drawer-mask {
    border-radius: 12px;
}

.book-page .n-button {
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

.book-page .n-button--primary-type {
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

.book-page .n-button:hover:not(.n-button--disabled) {
    transform: translateY(-1px);
}

.book-page .n-button:active:not(.n-button--disabled) {
    transform: translateY(0) scale(0.98);
}

.book-page .n-tag {
    --n-border-radius: 999px !important;
}

.book-page .n-card.book-card {
    --n-border-radius: 12px !important;
    --n-color: var(--mc-card-bg) !important;
    --n-color-modal: var(--mc-card-bg) !important;
    --n-border-color: var(--mc-border) !important;
    --n-title-text-color: var(--mc-text) !important;
    --n-text-color: var(--mc-text) !important;
    --n-box-shadow: none !important;
}

.book-summary-drawer .n-drawer-content {
    --n-color: var(--mc-panel-bg-solid) !important;
    --n-border-color: var(--mc-border) !important;
    --n-text-color: var(--mc-text) !important;
    --n-title-text-color: var(--mc-text) !important;
    backdrop-filter: blur(20px) saturate(1.3);
    box-shadow: var(--mc-shadow-strong);
}

.book-summary-drawer .n-drawer-header {
    padding: 16px 18px !important;
}

.book-summary-drawer .n-drawer-header__main {
    width: 100%;
}

.book-summary-drawer .n-drawer-body-content-wrapper {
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

.book-file-drawer .n-drawer-content {
    --n-color: var(--mc-panel-bg-solid) !important;
    --n-border-color: var(--mc-border) !important;
    --n-text-color: var(--mc-text) !important;
    --n-title-text-color: var(--mc-text) !important;
    backdrop-filter: blur(16px) saturate(1.2);
    border-radius: 14px;
    box-shadow: var(--mc-shadow-strong);
}
</style>
