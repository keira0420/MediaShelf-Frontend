<template>
    <div class="rounded-xl h-full flex flex-col min-h-0">
        <div id="pdf-container" class="w-full h-full flex-1 min-h-0"></div>
    </div>
</template>

<script lang="ts" setup>
import {configOption, configPdfApiOptions, initPdfView} from "@sunsetglow/vue-pdf-viewer";
import "@sunsetglow/vue-pdf-viewer/dist/style.css";
import {onBeforeUnmount, onMounted, ref, watch} from "vue";
import {getProgressApi, updateProgressApi} from "@/apis";

const loading = ref(false);
const isMobile = ref(window.innerWidth <= 768); // 监听窗口宽度
const currentPage = ref(1);
const currentScrollTop = ref(0);

const MEDIA_TYPE = "PDF";

let saveTimer: ReturnType<typeof setTimeout> | null = null;
let listScrollEl: HTMLElement | null = null;
let restoredPage = 1;
let restoredScrollTop = 0;

const props = defineProps({
    bookId: {
        type: String,
        required: true,
    },
});

const pdfPath = new URL(
    "@sunsetglow/vue-pdf-viewer/dist/libs/pdf.worker.min.js",
    import.meta.url
).href;

function updateIsMobile() {
    isMobile.value = window.innerWidth <= 768;
}

function getNumericBookId(): number | null {
    const numericId = Number(props.bookId);
    if (!Number.isFinite(numericId) || numericId <= 0) {
        return null;
    }
    return numericId;
}

function scheduleSaveProgress() {
    if (saveTimer) {
        clearTimeout(saveTimer);
    }
    saveTimer = setTimeout(() => {
        saveProgress();
    }, 300);
}

function saveProgress() {
    const numericBookId = getNumericBookId();
    if (numericBookId == null) {
        return;
    }
    updateProgressApi({
        mediaId: numericBookId,
        progress: Math.max(1, currentPage.value),
        subProgress: Math.max(0, Math.floor(currentScrollTop.value)),
        mediaType: MEDIA_TYPE
    }).catch(() => {
    });
}

function computeCurrentPageByScroll(el: HTMLElement) {
    const pageNodes = Array.from(el.children) as HTMLElement[];
    if (!pageNodes.length) {
        return;
    }
    const ratio = Number(configOption.value?.visibleWindowPageRatio ?? 0.5);
    let totalHeight = 0;
    let page = 1;

    for (let i = 0; i < pageNodes.length; i++) {
        const node = pageNodes[i];
        const triggerOffset = node.clientHeight * ratio;
        if (totalHeight < el.scrollTop + triggerOffset) {
            const id = node.id?.replace("scrollIntIndex-", "");
            const parsed = Number(id);
            page = Number.isFinite(parsed) && parsed > 0 ? parsed : i + 1;
        }
        totalHeight += node.clientHeight + 10;
    }

    currentPage.value = page;
}

function handlePdfListScroll(event: Event) {
    const el = event.target as HTMLElement | null;
    if (!el) {
        return;
    }
    currentScrollTop.value = el.scrollTop;
    computeCurrentPageByScroll(el);
    scheduleSaveProgress();
}

function bindPdfListScrollListener(retryCount = 0) {
    const nextEl = document.querySelector("#pdf-container .pdf-list-container") as HTMLElement | null;

    if (!nextEl) {
        if (retryCount < 20) {
            setTimeout(() => {
                bindPdfListScrollListener(retryCount + 1);
            }, 100);
        }
        return;
    }

    if (listScrollEl && listScrollEl !== nextEl) {
        listScrollEl.removeEventListener("scroll", handlePdfListScroll);
    }

    listScrollEl = nextEl;
    listScrollEl.removeEventListener("scroll", handlePdfListScroll);
    listScrollEl.addEventListener("scroll", handlePdfListScroll, {passive: true});
}

async function loadReaderProgress(numericBookId: number) {
    let page = 1;
    let scrollTop = 0;

    await getProgressApi({bookId: numericBookId, mediaType: MEDIA_TYPE})
        .then((res: { progress: number; subProgress: number }) => {
            const savedPage = Number(res?.progress ?? 0);
            const savedScroll = Number(res?.subProgress ?? 0);

            if (Number.isFinite(savedPage) && savedPage > 0) {
                page = savedPage;
            }
            if (Number.isFinite(savedScroll) && savedScroll > 0) {
                scrollTop = savedScroll;
            }
        })
        .catch(() => {
            page = 1;
            scrollTop = 0;
        });

    restoredPage = page;
    restoredScrollTop = scrollTop;
    currentPage.value = page;
    currentScrollTop.value = scrollTop;
}

async function initReader() {
    const numericBookId = getNumericBookId();
    if (numericBookId == null) {
        return;
    }

    const baseURL = import.meta.env.VITE_APP_INTERFACE_URL;
    await loadReaderProgress(numericBookId);

    loading.value = true;
    initPdfView(document.querySelector("#pdf-container") as HTMLElement, {
        loadFileUrl: `${baseURL}book/file/pdf?range=true&bookId=${props.bookId}`,
        pdfPath: pdfPath,
        loading: (load: boolean) => {
            loading.value = load;
            if (!load) {
                bindPdfListScrollListener();
                if (restoredPage > 1) {
                    setTimeout(() => {
                        configPdfApiOptions.handleChange(restoredPage);
                    }, 120);
                }
                if (restoredScrollTop > 0) {
                    setTimeout(() => {
                        if (listScrollEl) {
                            listScrollEl.scrollTop = restoredScrollTop;
                        }
                    }, 220);
                }
            }
        },
        pdfOption: {
            search: true,
            scale: true,
            pdfImageView: true,
            page: true,
            navShow: true,
            navigationShow: !isMobile.value, // 💡 在手机上隐藏左侧导航
            pdfViewResize: true,
            toolShow: true,
            download: true,
            clearScale: 1.5,
            fileName: "preview.pdf",
            lang: "en",
            print: true,
            pageOption: {
                current: restoredPage
            },
            customPdfOption: {
                cMapPacked: true,
                cMapUrl: "https://cdn.jsdelivr.net/npm/pdfjs-dist@2.2.228/cmaps/",
                rangeChunkSize: 1024 * 1024,
                disableRange: false,
                disableStream: true,
                disableAutoFetch: true,
            },
            textLayer: true,
        },
    });
}

watch(
    () => configOption.value?.pageOption?.current,
    (page) => {
        const parsed = Number(page);
        if (!Number.isFinite(parsed) || parsed <= 0) {
            return;
        }
        currentPage.value = parsed;
        scheduleSaveProgress();
    }
);

onMounted(() => {
    updateIsMobile();
    window.addEventListener("resize", updateIsMobile);
    window.addEventListener("beforeunload", saveProgress);
    initReader();
});

onBeforeUnmount(() => {
    window.removeEventListener("resize", updateIsMobile);
    window.removeEventListener("beforeunload", saveProgress);

    if (listScrollEl) {
        listScrollEl.removeEventListener("scroll", handlePdfListScroll);
        listScrollEl = null;
    }
    if (saveTimer) {
        clearTimeout(saveTimer);
        saveTimer = null;
    }
    saveProgress();
});
</script>

<style scoped>
#pdf-container {
    overflow: hidden; /* 💡 让 PDF 内容不会超出容器 */
}

@media (max-width: 768px) {
    #pdf-container :deep(.pdf-tool-container) {
        display: grid !important;
        grid-template-columns: minmax(0, 1fr) auto;
        grid-template-rows: 36px 36px;
        align-items: center;
        height: 80px !important;
        min-height: 80px;
        padding: 4px 12px !important;
        row-gap: 2px;
    }

    #pdf-container :deep(.pdf-tool-container .tool-view) {
        grid-column: 1 / 2;
        grid-row: 1;
        display: flex !important;
        justify-content: flex-start !important;
        gap: 6px !important;
        min-width: 0;
    }

    #pdf-container :deep(.pdf-tool-container .navigation-container),
    #pdf-container :deep(.pdf-tool-container .tool-page) {
        display: flex !important;
        flex: 0 0 auto;
    }

    #pdf-container :deep(.pdf-tool-container .tool-content) {
        position: static !important;
        grid-column: 2 / 3;
        grid-row: 1;
        display: flex !important;
        justify-self: end;
        transform: none !important;
    }

    #pdf-container :deep(.pdf-tool-container > div:last-child) {
        grid-column: 1 / -1;
        grid-row: 2;
        display: flex !important;
        justify-content: flex-end;
        align-items: center;
    }
}

@media (max-width: 420px) {
    #pdf-container :deep(.pdf-tool-container) {
        padding: 4px 8px !important;
    }

    #pdf-container :deep(.pdf-tool-container .tool-view) {
        gap: 2px !important;
    }

    #pdf-container :deep(.pdf-tool-container .tool-content) {
        transform: scale(0.92) !important;
        transform-origin: right center;
    }
}
</style>
