<template>
    <div ref="drawerTargetRef" class="epub-page" :class="{ 'epub-page--dark': isDarkMode }">
        <div v-if="isMobile" class="epub-mobile h-full flex flex-col">
            <div class="epub-toolbar">
                <n-button :disabled="loading" @click="showMobileToc = true">
                    <template #icon>
                        <Icon icon="material-symbols:menu-book-rounded" :width="16" :height="16" />
                    </template>
                    目录
                </n-button>
                <div class="flex gap-2">
                    <n-button :disabled="loading" @click="prevPage" type="primary">
                        <template #icon>
                            <Icon icon="material-symbols:chevron-left-rounded" :width="16" :height="16" />
                        </template>
                        上一页
                    </n-button>
                    <n-button :disabled="loading" @click="nextPage" type="primary">
                        下一页
                        <template #icon>
                            <Icon icon="material-symbols:chevron-right-rounded" :width="16" :height="16" />
                        </template>
                    </n-button>
                </div>
            </div>

            <div class="flex-1 min-h-0 reader-body mt-2">
                <n-spin :show="loading" class="h-full reader-spin">
                    <div ref="epubContainerRef" :class="epubContainerClass"></div>
                </n-spin>
                <n-button type="primary" circle size="large" class="epub-illustration-button" :loading="illustrationLoading" title="AI 配图" @click.stop="handleIllustrationClick">
                    <template v-if="!illustrationLoading">
                        <Icon icon="material-symbols:image-search-rounded" :width="24" :height="24" />
                    </template>
                </n-button>
            </div>

            <n-drawer v-model:show="showMobileToc" placement="left" :width="240" :to="drawerTargetRef || undefined">
                <n-drawer-content title="目录" closable>
                    <n-scrollbar class="h-full">
                        <div>
                            <div v-if="tocMenuOptions.length === 0" class="epub-toc-empty">
                                <Icon icon="material-symbols:inbox-rounded" :width="22" :height="22" />
                                <span>暂无目录</span>
                            </div>
                            <n-menu v-else class="mc-menu" :value="activeMenuKey" :options="tocMenuOptions" :accordion="true" @update:value="handleMenuUpdate" />
                        </div>
                    </n-scrollbar>
                </n-drawer-content>
            </n-drawer>
        </div>

        <div v-else class="desktop-layout h-full" :class="{ 'desktop-layout-xl': isXlDesktop }">
            <n-card title="目录" class="toc-card-desktop">
                <template #header-extra>
                    <Icon icon="material-symbols:menu-book-outline-rounded" :width="18" :height="18" class="epub-toc-icon" />
                </template>
                <n-scrollbar class="h-full">
                    <div class="pr-2">
                        <div v-if="tocMenuOptions.length === 0" class="epub-toc-empty">
                            <Icon icon="material-symbols:inbox-rounded" :width="22" :height="22" />
                            <span>暂无目录</span>
                        </div>
                        <n-menu v-else class="mc-menu" :value="activeMenuKey" :options="tocMenuOptions" :accordion="true" @update:value="handleMenuUpdate" />
                    </div>
                </n-scrollbar>
            </n-card>

            <div class="desktop-reader-wrap h-full">
                <div class="reader-panel h-full">
                    <div class="epub-toolbar epub-toolbar--end">
                        <div class="epub-toolbar-meta">
                            <Icon icon="material-symbols:auto-stories-rounded" :width="18" :height="18" />
                            <span>阅读面板</span>
                        </div>
                        <div class="flex gap-2">
                            <n-button :disabled="loading" @click="prevPage" type="primary">
                                <template #icon>
                                    <Icon icon="material-symbols:chevron-left-rounded" :width="16" :height="16" />
                                </template>
                                上一页
                            </n-button>
                            <n-button :disabled="loading" @click="nextPage" type="primary">
                                下一页
                                <template #icon>
                                    <Icon icon="material-symbols:chevron-right-rounded" :width="16" :height="16" />
                                </template>
                            </n-button>
                        </div>
                    </div>
                    <div class="flex-1 min-h-0 reader-body mt-2">
                        <n-spin :show="loading" class="h-full reader-spin">
                            <div ref="epubContainerRef" :class="epubContainerClass"></div>
                        </n-spin>
                        <n-button type="primary" circle size="large" class="epub-illustration-button" :loading="illustrationLoading" title="AI 配图" @click.stop="handleIllustrationClick">
                            <template v-if="!illustrationLoading">
                                <Icon icon="material-symbols:image-search-rounded" :width="24" :height="24" />
                            </template>
                        </n-button>
                    </div>
                </div>
            </div>
        </div>

        <n-modal v-model:show="illustrationModalVisible" :mask-closable="false" :close-on-esc="!illustrationLoading" :block-scroll="false" class="picture-modal-wrap">
            <n-card :title="illustrationModalTitle" class="picture-modal epub-illustration-modal" :closable="!illustrationLoading" @close="closeIllustrationModal">
                <n-spin :show="illustrationLoading">
                    <div v-if="illustrationLoading" class="epub-illustration-status">
                    </div>
                    <div v-else-if="illustrationImageUrl" class="epub-illustration-result">
                        <n-button type="primary" circle size="large" class="epub-illustration-nav-button epub-illustration-nav-button--prev" title="上一张" :disabled="!hasPreviousIllustration" @click.stop="showPreviousIllustration">
                            <Icon icon="material-symbols:chevron-left-rounded" :width="24" :height="24" />
                        </n-button>
                        <img :src="illustrationImageUrl" alt="AI 配图" />
                        <n-button type="primary" circle size="large" class="epub-illustration-nav-button epub-illustration-nav-button--next" title="下一张" :disabled="!hasNextIllustration" @click.stop="showNextIllustration">
                            <Icon icon="material-symbols:chevron-right-rounded" :width="24" :height="24" />
                        </n-button>
                    </div>
                    <div v-else class="epub-illustration-status">
                        <div class="epub-illustration-status-title">暂无图片</div>
                    </div>
                </n-spin>
            </n-card>
        </n-modal>
    </div>
</template>

<script lang="ts" setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import ePub, { Book, NavItem, Rendition } from "epubjs";
import type { MenuOption } from "naive-ui";
import { useMessage } from "naive-ui";
import { Icon } from "@iconify/vue";
import axios from "axios";
import { generateBookIllustrationApi, getBookIllustrationsApi, getProgressApi, updateProgressApi } from "@/apis";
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

const props = defineProps({
    bookId: {
        type: String,
        required: true
    }
});

const loading = ref(false);
const drawerTargetRef = ref<HTMLElement | null>(null);
const epubContainerRef = ref<HTMLElement | null>(null);
const readerReady = ref(false);
const viewportWidth = ref(window.innerWidth);
const isMobile = computed(() => viewportWidth.value <= 768);
const isXlDesktop = computed(() => viewportWidth.value >= 1280);
const showMobileToc = ref(false);
const tocItems = ref<NavItem[]>([]);
const activeMenuKey = ref<string | null>(null);
const lastProgress = ref(0);
const lastSubProgress = ref(0);
const themeStore = useThemeStore();
const message = useMessage();
const isDarkMode = computed(() => themeStore.darkMode);
const epubContainerClass = computed(() =>
    isDarkMode.value
        ? "epub-container epub-container-dark rounded-xl border border-gray-700"
        : "epub-container epub-container-light rounded-xl border border-gray-200"
);

let book: Book | null = null;
let rendition: Rendition | null = null;
let resizeTimer: ReturnType<typeof setTimeout> | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;

const MEDIA_TYPE = "EPUB";

interface BookIllustrationVO {
    description: string;
    url: string;
}

const illustrationModalVisible = ref(false);
const illustrationLoading = ref(false);
const illustrationImageUrl = ref("");
const illustrationModalTitle = ref("AI 配图");
const pendingIllustrationDescription = ref("");
const bookIllustrations = ref<BookIllustrationVO[]>([]);
const modalIllustrations = ref<BookIllustrationVO[]>([]);
const modalIllustrationIndex = ref(0);
const activeEpubMarkerGroups = new Map<string, BookIllustrationVO[]>();
let markerGroupSeq = 0;
let illustrationPendingTimer: ReturnType<typeof setTimeout> | null = null;

const hasPreviousIllustration = computed(() => modalIllustrationIndex.value > 0);
const hasNextIllustration = computed(() => modalIllustrationIndex.value < modalIllustrations.value.length - 1);

function normalizeMatchText(value: string | null | undefined): string {
    return (value ?? "").replace(/\s+/g, "");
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
    annotateRenderedEpubContents();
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
    const bookId = getNumericBookId();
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

function applyRenditionTheme() {
    if (!rendition) {
        return;
    }

    rendition.themes.register("reader-light", {
        html: {
            "background-color": "#ffffff !important"
        },
        body: {
            "background-color": "#ffffff !important",
            color: "#111827 !important"
        },
        "*": {
            color: "#111827 !important"
        },
        a: {
            color: "#2563eb !important"
        }
    });

    rendition.themes.register("reader-dark", {
        html: {
            "background-color": "#0b1220 !important"
        },
        body: {
            "background-color": "#0b1220 !important",
            color: "#e5e7eb !important"
        },
        "*": {
            color: "#e5e7eb !important"
        },
        a: {
            color: "#93c5fd !important"
        }
    });

    rendition.themes.select(isDarkMode.value ? "reader-dark" : "reader-light");
}

const tocMenuData = computed(() => {
    const keyToHref: Record<string, string> = {};
    const normalizedHrefToKey: Record<string, string> = {};

    const buildOptions = (items: NavItem[], parentKey: string): MenuOption[] => {
        return items.map((item, index) => {
            const key = `${parentKey}${index}-${item.id || item.href || "toc"}`;
            const href = String(item.href || "");
            const normalizedHref = normalizeHref(href);

            if (href) {
                keyToHref[key] = href;
            }
            if (normalizedHref && !normalizedHrefToKey[normalizedHref]) {
                normalizedHrefToKey[normalizedHref] = key;
            }

            return {
                key,
                label: item.label || href || `章节 ${index + 1}`,
                children: item.subitems?.length ? buildOptions(item.subitems, `${key}-`) : undefined
            };
        });
    };

    return {
        options: buildOptions(tocItems.value, "toc-"),
        keyToHref,
        normalizedHrefToKey
    };
});

const tocMenuOptions = computed<MenuOption[]>(() => tocMenuData.value.options);

function normalizeHref(href: string): string {
    return String(href || "").split("#")[0];
}

function getNumericBookId(): number | null {
    const numericId = Number(props.bookId);
    if (!Number.isFinite(numericId) || numericId <= 0) {
        return null;
    }
    return numericId;
}

function destroyReader() {
    if (rendition) {
        rendition.off("relocated", handleRelocated as any);
        rendition.off("rendered", handleRendered as any);
    }
    rendition?.destroy();
    book?.destroy();
    rendition = null;
    book = null;
    readerReady.value = false;
    tocItems.value = [];
    activeMenuKey.value = null;
    activeEpubMarkerGroups.clear();
}

function scheduleSaveProgress() {
    if (saveTimer) {
        clearTimeout(saveTimer);
    }
    saveTimer = setTimeout(() => {
        persistProgress();
    }, 300);
}

function persistProgress() {
    const numericBookId = getNumericBookId();
    if (numericBookId == null) {
        return;
    }
    updateProgressApi({
        mediaId: numericBookId,
        progress: lastProgress.value,
        subProgress: lastSubProgress.value,
        mediaType: MEDIA_TYPE
    });
}

function handleRelocated(location: any) {
    const progress = Number(location?.start?.location ?? 0);
    const subProgress = Number(location?.start?.displayed?.page ?? 0);
    const currentHref = String(location?.start?.href ?? "");

    if (!Number.isNaN(progress)) {
        lastProgress.value = progress;
    }
    if (!Number.isNaN(subProgress)) {
        lastSubProgress.value = subProgress;
    }
    if (currentHref) {
        const menuKey = tocMenuData.value.normalizedHrefToKey[normalizeHref(currentHref)];
        if (menuKey) {
            activeMenuKey.value = menuKey;
        }
    }

    scheduleSaveProgress();
    setTimeout(() => {
        annotateRenderedEpubContents();
    }, 80);
}

function handleRendered(_section: unknown, view: any) {
    annotateEpubContents(view?.contents);
}

async function jumpToToc(href: string) {
    if (!rendition || !href) {
        return;
    }
    await rendition.display(href);
    if (isMobile.value) {
        showMobileToc.value = false;
    }
}

function handleMenuUpdate(value: string) {
    activeMenuKey.value = value;
    const href = tocMenuData.value.keyToHref[value];
    if (href) {
        jumpToToc(href);
    }
}

async function initReader() {
    const numericBookId = getNumericBookId();
    if (numericBookId == null || !epubContainerRef.value) {
        return;
    }

    destroyReader();
    loading.value = true;
    loadIllustrations(numericBookId);
    restorePendingIllustration(numericBookId);

    try {
        const baseURL = import.meta.env.VITE_APP_INTERFACE_URL;
        const token = localStorage.getItem("token") || "";
        const headers = token ? { Authorization: `Bearer ${token}` } : {};
        let restoredProgress = 0;

        await getProgressApi({ bookId: numericBookId, mediaType: MEDIA_TYPE })
            .then((res: { progress: number; subProgress: number }) => {
                restoredProgress = Number(res?.progress ?? 0);
                lastProgress.value = restoredProgress;
                lastSubProgress.value = Number(res?.subProgress ?? 0);
            })
            .catch(() => {
                restoredProgress = 0;
                lastProgress.value = 0;
                lastSubProgress.value = 0;
            });

        const response = await axios.get(`${baseURL}book/file/epub`, {
            params: { bookId: numericBookId },
            responseType: "arraybuffer",
            headers
        });

        book = ePub(response.data as ArrayBuffer);
        const navigation = await book.loaded.navigation;
        tocItems.value = Array.isArray(navigation?.toc) ? navigation.toc : [];

        rendition = book.renderTo(epubContainerRef.value, {
            width: "100%",
            height: "100%",
            spread: "none",
            allowScriptedContent: true
        });
        applyRenditionTheme();

        await book.ready;
        await book.locations.generate(1200);

        let displayTarget: string | undefined;
        if (restoredProgress > 0) {
            const maxLocation = Math.max(book.locations.length() - 1, 0);
            const safeLocation = Math.min(restoredProgress, maxLocation);
            displayTarget = book.locations.cfiFromLocation(safeLocation);
        }

        rendition.on("rendered", handleRendered as any);
        await rendition.display(displayTarget);
        rendition.on("relocated", handleRelocated as any);
        readerReady.value = true;
        annotateRenderedEpubContents();
        resizeRendition();
    } catch (error) {
        console.error(error);
        window.$message?.error("EPUB 加载失败");
    } finally {
        loading.value = false;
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
            annotateRenderedEpubContents();
        })
        .catch((error: unknown) => {
            console.error(error);
            bookIllustrations.value = [];
        });
}

function getRenderedContents(): any[] {
    if (!rendition) return [];
    const getContents = (rendition as any).getContents;
    if (typeof getContents !== "function") return [];
    const contents = getContents.call(rendition);
    return Array.isArray(contents) ? contents : [];
}

function getSelectedEpubText(): string {
    const selectedParts: string[] = [];

    getRenderedContents().forEach((contents) => {
        const selection = contents?.window?.getSelection?.();
        if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return;
        const selectedText = selection.toString().trim();
        if (selectedText) selectedParts.push(selectedText);
    });

    return selectedParts.join("\n").trim();
}

async function handleIllustrationClick(): Promise<void> {
    const bookId = getNumericBookId();
    if (!bookId) {
        message.warning("未提供有效书籍 ID");
        return;
    }

    const description = getSelectedEpubText();
    if (!description) {
        message.warning("请选中 EPUB 正文文本");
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

function annotateRenderedEpubContents(): void {
    activeEpubMarkerGroups.clear();
    getRenderedContents().forEach((contents) => {
        annotateEpubContents(contents);
    });
}

function annotateEpubContents(contents: any): void {
    const doc = contents?.document as Document | undefined;
    if (!doc?.body) return;

    doc.querySelectorAll(".epub-illustration-marker").forEach((marker) => marker.remove());

    const illustrations = bookIllustrations.value.filter((illustration) => {
        return Boolean(normalizeMatchText(illustration.description) && illustration.url?.trim());
    });
    if (illustrations.length === 0) return;

    ensureEpubMarkerStyle(doc);

    const candidates = Array.from(doc.body.querySelectorAll("p, div, section, article, blockquote, li, span"))
        .filter((element) => {
            if (element.querySelector(".epub-illustration-marker")) return false;
            const text = normalizeMatchText(element.textContent);
            return text.length > 0;
        });

    candidates.forEach((element) => {
        const elementText = normalizeMatchText(element.textContent);
        const matchedIllustrations = illustrations.filter((illustration) => {
            const description = normalizeMatchText(illustration.description);
            return Boolean(description && elementText.includes(description));
        });
        if (matchedIllustrations.length === 0) return;

        const childHasMatch = Array.from(element.children).some((child) => {
            if (child.classList.contains("epub-illustration-marker")) return false;
            const childText = normalizeMatchText(child.textContent);
            return matchedIllustrations.some((illustration) => childText.includes(normalizeMatchText(illustration.description)));
        });
        if (childHasMatch) return;

        const markerId = `epub-illustration-${markerGroupSeq += 1}`;
        activeEpubMarkerGroups.set(markerId, matchedIllustrations);

        const marker = doc.createElement("button");
        marker.type = "button";
        marker.className = "epub-illustration-marker";
        marker.dataset.markerId = markerId;
        marker.title = "查看已生成配图";
        marker.innerHTML = `
            <svg viewBox="0 0 24 24" aria-hidden="true">
                <path fill="currentColor" d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2Zm0 14.8L15.4 13c-.4-.53-1.2-.53-1.6 0l-2.3 3.07L9.9 13.93c-.4-.53-1.2-.53-1.6 0L5 18.33V5h14v12.8ZM8.5 11C9.33 11 10 10.33 10 9.5S9.33 8 8.5 8S7 8.67 7 9.5S7.67 11 8.5 11Z" />
            </svg>
        `;
        marker.addEventListener("click", (event) => {
            event.preventDefault();
            event.stopPropagation();
            const group = activeEpubMarkerGroups.get(markerId) ?? [];
            openExistingIllustrations(group);
        });

        element.appendChild(doc.createTextNode(" "));
        element.appendChild(marker);
    });
}

function ensureEpubMarkerStyle(doc: Document): void {
    const existingStyle = doc.getElementById("epub-illustration-marker-style");
    const style = existingStyle ?? doc.createElement("style");
    const rootStyles = getComputedStyle(document.documentElement);
    const accent = rootStyles.getPropertyValue("--mc-accent").trim() || "#0ea5e9";
    const accentHover = rootStyles.getPropertyValue("--mc-accent-hover").trim() || accent;
    const highlight = rootStyles.getPropertyValue("--mc-highlight").trim() || "inset 0 1px 0 rgba(255, 255, 255, 0.35)";
    style.id = "epub-illustration-marker-style";
    style.textContent = `
        .epub-illustration-marker {
            display: inline-flex !important;
            width: 28px !important;
            min-width: 28px !important;
            height: 28px !important;
            min-height: 28px !important;
            align-items: center !important;
            justify-content: center !important;
            margin: 0 0 0 8px !important;
            padding: 0 !important;
            vertical-align: -5px !important;
            border: 1px solid ${accent} !important;
            border-radius: 10px !important;
            background: ${accent} !important;
            color: #ffffff !important;
            line-height: 1 !important;
            cursor: pointer !important;
            appearance: none !important;
            box-sizing: border-box !important;
            transition: transform 0.18s ease, box-shadow 0.18s ease, filter 0.18s ease !important;
        }
        .epub-illustration-marker svg {
            display: block !important;
            width: 17px !important;
            height: 17px !important;
            flex-shrink: 0 !important;
            color: #ffffff !important;
        }
        .epub-illustration-marker svg *,
        .epub-illustration-marker path {
            color: #ffffff !important;
            fill: #ffffff !important;
        }
        .epub-illustration-marker:hover {
            transform: translateY(-1px) !important;
            background: ${accentHover} !important;
            border-color: ${accentHover} !important;
        }
        .epub-illustration-marker:active {
            transform: translateY(0) scale(0.96) !important;
        }
    `;
    if (!existingStyle) {
        doc.head.appendChild(style);
    }
}

async function prevPage() {
    await rendition?.prev();
}

async function nextPage() {
    await rendition?.next();
}

function resizeRendition() {
    if (resizeTimer) {
        clearTimeout(resizeTimer);
    }

    resizeTimer = setTimeout(() => {
        if (!rendition || !epubContainerRef.value || !readerReady.value) {
            return;
        }
        if (!(rendition as any).manager) {
            return;
        }
        const width = epubContainerRef.value.clientWidth;
        const height = epubContainerRef.value.clientHeight;
        if (width < 50 || height < 50) {
            resizeTimer = setTimeout(() => {
                resizeRendition();
            }, 120);
            return;
        }

        rendition.resize(width, height);
    }, 80);
}

function handleWindowResize() {
    const prevIsMobile = isMobile.value;
    viewportWidth.value = window.innerWidth;
    const nextIsMobile = isMobile.value;
    if (nextIsMobile !== prevIsMobile) {
        showMobileToc.value = false;
        initReader();
        return;
    }
    resizeRendition();
}

watch(
    () => props.bookId,
    () => {
        initReader();
    }
);

watch(
    () => themeStore.darkMode,
    () => {
        applyRenditionTheme();
        annotateRenderedEpubContents();
    }
);

onMounted(() => {
    initReader();
    const bookId = getNumericBookId();
    if (bookId) {
        restorePendingIllustration(bookId);
    }
    window.addEventListener("resize", handleWindowResize);
    window.addEventListener("beforeunload", persistProgress);
});

onBeforeUnmount(() => {
    clearIllustrationPendingTimer();
    window.removeEventListener("resize", handleWindowResize);
    window.removeEventListener("beforeunload", persistProgress);

    if (resizeTimer) {
        clearTimeout(resizeTimer);
        resizeTimer = null;
    }
    if (saveTimer) {
        clearTimeout(saveTimer);
        saveTimer = null;
    }

    persistProgress();
    destroyReader();
});
</script>

<style scoped>
.epub-page {
    height: 100%;
    position: relative;
    isolation: isolate;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    min-height: 0;
    padding: 14px;
    box-sizing: border-box;
    background: var(--mc-shell-bg);
    backdrop-filter: blur(9px);
    color: var(--mc-text);
}

.epub-page::before {
    content: "";
    position: absolute;
    inset: 0;
    z-index: 0;
    pointer-events: none;
    background:
        radial-gradient(circle at 18% 22%, var(--mc-card-bg), transparent 45%),
        linear-gradient(180deg, rgba(6, 10, 20, 0.08), rgba(6, 10, 20, 0.18));
}

.epub-page>* {
    position: relative;
    z-index: 1;
}

/* 玻璃工具栏 */
.epub-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 10px 14px;
    border: 1px solid var(--mc-border);
    border-radius: var(--mc-radius-sm);
    background: var(--mc-panel-bg);
    backdrop-filter: blur(9px);
    box-shadow: var(--mc-highlight);
    flex-shrink: 0;
    transition: border-color 0.2s ease, background 0.2s ease;
}

.epub-toolbar:hover {
    border-color: var(--mc-border-active);
}

.epub-toolbar--end {
    justify-content: space-between;
}

.epub-toolbar-meta {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    color: var(--mc-text-secondary);
    font-size: 13px;
    font-weight: 600;
}

.epub-toolbar-meta> :deep(svg),
.epub-toolbar-meta>svg {
    color: var(--mc-accent);
}

.reader-panel {
    min-width: 0;
    display: flex;
    flex-direction: column;
    padding: 12px;
    border: 1px solid var(--mc-border);
    border-radius: var(--mc-radius);
    background: var(--mc-panel-bg);
    backdrop-filter: blur(9px);
    box-shadow: var(--mc-highlight), var(--mc-shadow);
    transition: border-color 0.25s ease, box-shadow 0.25s ease;
}

.reader-panel:hover {
    border-color: var(--mc-border-active);
    box-shadow: var(--mc-highlight), var(--mc-shadow-strong);
}

.desktop-layout {
    height: 100%;
    display: flex;
    gap: 16px;
}

.toc-card-desktop {
    height: 100%;
    width: 280px;
    flex-shrink: 0;
    --n-border-radius: 14px !important;
    --n-color: var(--mc-panel-bg) !important;
    --n-border-color: var(--mc-border) !important;
    --n-title-text-color: var(--mc-text) !important;
    --n-text-color: var(--mc-text) !important;
    --n-box-shadow: none !important;
    border: 1px solid var(--mc-border) !important;
    background: var(--mc-panel-bg) !important;
    backdrop-filter: blur(9px);
    box-shadow: var(--mc-highlight), var(--mc-shadow) !important;
    transition: border-color 0.25s ease, box-shadow 0.25s ease;
}

.toc-card-desktop:hover {
    border-color: var(--mc-border-active) !important;
    box-shadow: var(--mc-highlight), var(--mc-shadow-strong) !important;
}

.toc-card-desktop :deep(.n-card-header) {
    padding-bottom: 12px;
}

.toc-card-desktop :deep(.n-card-header__main) {
    font-weight: 700;
}

.epub-toc-icon {
    color: var(--mc-accent);
}

.toc-card-desktop :deep(.n-card__content) {
    height: calc(100% - 56px);
    padding-top: 8px;
}

/* 目录菜单项复用全局 mc-menu 样式（见 VerticalMenu.vue 的非 scoped style） */
.toc-card-desktop :deep(.n-menu),
.epub-page :deep(.n-menu) {
    --n-item-color-hover: var(--mc-card-bg-hover) !important;
    --n-item-color-active: var(--mc-accent-soft) !important;
    --n-item-color-active-hover: var(--mc-card-bg-hover) !important;
    --n-item-text-color: var(--mc-text-secondary) !important;
    --n-item-text-color-hover: var(--mc-text) !important;
    --n-item-text-color-active: var(--mc-text) !important;
    --n-item-text-color-active-hover: var(--mc-text) !important;
    --n-item-icon-color: var(--mc-text-muted) !important;
    --n-item-icon-color-hover: var(--mc-accent) !important;
    --n-item-icon-color-active: var(--mc-accent) !important;
    --n-item-icon-color-active-hover: var(--mc-accent) !important;
}

.desktop-reader-wrap {
    height: 100%;
    flex: 1;
    min-width: 0;
    display: flex;
    justify-content: center;
    align-items: stretch;
}

.desktop-reader-wrap .reader-panel {
    width: 100%;
    max-width: min(100%, 1280px);
    margin-inline: auto;
}

.reader-body {
    position: relative;
    height: 100%;
    min-height: 0;
}

.epub-illustration-button {
    position: absolute;
    top: 14px;
    right: 14px;
    z-index: 4;
    box-shadow: 0 8px 20px rgba(0, 0, 0, 0.22);
    color: #ffffff;
}

.epub-illustration-result {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 260px;
    width: 100%;
}

.epub-illustration-result img {
    display: block;
    max-width: 100%;
    max-height: min(68vh, 720px);
    border-radius: 10px;
    object-fit: contain;
    box-shadow: 0 18px 48px rgba(0, 0, 0, 0.34);
}

.epub-illustration-nav-button {
    position: absolute;
    top: 50%;
    z-index: 2;
    transform: translateY(-50%);
}

.epub-illustration-nav-button--prev {
    left: 14px;
}

.epub-illustration-nav-button--next {
    right: 14px;
}

.epub-illustration-status {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    min-height: 260px;
    gap: 8px;
    text-align: center;
}

.epub-illustration-status-title {
    color: var(--mc-text);
    font-size: 15px;
    font-weight: 700;
}

.epub-illustration-status-desc {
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

.epub-container {
    width: 100%;
    height: 100%;
    overflow: hidden;
    border-radius: var(--mc-radius);
    border: 1px solid var(--mc-border);
    box-shadow: var(--mc-highlight), var(--mc-shadow);
    transition: border-color 0.25s ease, box-shadow 0.25s ease;
}

.epub-container:hover {
    border-color: var(--mc-border-active);
    box-shadow: var(--mc-highlight), var(--mc-shadow-strong);
}

.epub-container-light {
    background: #ffffff;
}

.epub-container-dark {
    background: #0b1220;
}

.epub-container-dark :deep(iframe) {
    background: #0b1220;
}

.epub-toc-empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    padding: 18px 12px;
    color: var(--mc-text-muted);
    font-size: 13px;
    text-align: center;
}

.epub-toc-empty> :deep(svg),
.epub-toc-empty>svg {
    opacity: 0.55;
}

@media (min-width: 1280px) {
    .desktop-layout-xl {
        gap: 20px;
    }

    .desktop-layout-xl .toc-card-desktop {
        width: 300px;
    }
}

@media (max-width: 768px) {
    .epub-page {
        padding: 10px;
    }

    .desktop-layout {
        gap: 10px;
    }

    .reader-panel {
        padding: 10px;
    }
}

/* 页面入场动画 */
.epub-page {
    animation: epub-fade-in 0.32s ease both;
}

@keyframes epub-fade-in {
    from {
        opacity: 0;
        transform: translateY(8px);
    }

    to {
        opacity: 1;
        transform: translateY(0);
    }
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

.picture-modal .epub-illustration-nav-button.n-button {
    width: 42px !important;
    min-width: 42px !important;
    height: 42px !important;
    padding: 0 !important;
    opacity: 0.94;
    box-shadow: 0 16px 34px rgba(15, 23, 42, 0.3), var(--mc-highlight);
}

.picture-modal .epub-illustration-nav-button.n-button:hover:not(.n-button--disabled) {
    transform: translateY(-50%) translateY(-1px);
}

.picture-modal .epub-illustration-nav-button.n-button:active:not(.n-button--disabled) {
    transform: translateY(-50%) scale(0.96);
}

.picture-modal .epub-illustration-nav-button.n-button--disabled {
    opacity: 0.38;
    box-shadow: var(--mc-highlight);
}

.epub-illustration-modal .n-spin-container,
.epub-illustration-modal .n-spin-content {
    min-height: 260px;
}

.epub-page .n-button {
    --n-text-color: var(--mc-text-secondary) !important;
    --n-text-color-hover: var(--mc-text) !important;
    --n-border: 1px solid var(--mc-border) !important;
    --n-border-hover: 1px solid var(--mc-border-active) !important;
    --n-color: var(--mc-card-bg) !important;
    --n-color-hover: var(--mc-card-bg-hover) !important;
    --n-color-pressed: var(--mc-card-bg-hover) !important;
    --n-border-radius: 10px !important;
    transition: background 0.2s ease, transform 0.2s ease, border-color 0.2s ease, color 0.2s ease;
}

.epub-page .n-button:hover:not(:disabled) {
    transform: translateY(-1px);
}

.epub-page .n-button:active:not(:disabled) {
    transform: translateY(0) scale(0.985);
}

.epub-page .n-button--primary-type {
    --n-color: var(--mc-accent) !important;
    --n-color-hover: var(--mc-accent-hover) !important;
    --n-color-pressed: var(--mc-accent) !important;
    --n-border: 1px solid var(--mc-accent) !important;
    --n-border-hover: 1px solid var(--mc-accent-hover) !important;
    --n-text-color: #ffffff !important;
    --n-text-color-hover: #ffffff !important;
    box-shadow: 0 8px 20px -8px var(--mc-accent);
}

.epub-page .n-button:disabled {
    opacity: 0.55;
}

.epub-page .n-drawer-content {
    --n-color: var(--mc-panel-bg-solid) !important;
    --n-border-color: var(--mc-border) !important;
    --n-text-color: var(--mc-text) !important;
    --n-title-text-color: var(--mc-text) !important;
    backdrop-filter: blur(20px) saturate(1.3);
    box-shadow: var(--mc-shadow-strong);
}

.epub-page .n-drawer-body-content-wrapper {
    padding: 10px !important;
}
</style>
