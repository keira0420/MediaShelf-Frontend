<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { Icon } from "@iconify/vue";
import { NScrollbar } from "naive-ui";
import {
    createPictureFolderApi,
    deletePictureFilesApi,
    deletePictureFolderApi,
    generatePictureIllustrationApi,
    getPictureFileDetailApi,
    getPictureRootApi,
    listPictureIllustrationsApi,
    listPictureIllustrationStylesApi,
    listPictureChildFoldersApi,
    movePictureFilesApi,
    movePictureFolderApi,
    pagePictureFilesApi,
    pictureContentUrl,
    pictureThumbnailUrl,
    renamePictureFileApi,
    renamePictureFolderApi,
    searchPictureApi
} from "@/apis";
import type {
    PictureFile,
    PictureFileDetail,
    PictureFolder,
    PictureIllustration,
    PictureIllustrationStyle,
    PictureMetadata,
    PicturePageQuery,
    PictureSearchItem,
    PictureSortBy,
    PictureSortOrder
} from "@/interface";
import { useThemeStore } from "@/store";
import { useBasicLayout } from "@/composables";
import {
    clearPictureIllustrationPending,
    createIllustrationRequestId,
    getAnyPendingPictureIllustration,
    getPictureIllustrationPendingRemainingMs,
    getPendingPictureIllustration,
    isPictureIllustrationMessageForPending,
    markPictureIllustrationPending,
    usePictureIllustrationSocket
} from "@/composables/usePictureIllustrationSocket";
import type {
    PictureIllustrationStatus,
    PictureIllustrationWsMessage
} from "@/composables/usePictureIllustrationSocket";
import { fetchAuthBlob } from "@/utils/blob";

const theme = useThemeStore();
const { isMobile } = useBasicLayout();
const minHeight = computed(() => (theme.tab.height + theme.header.height));
const pageScrollComponent = computed(() => isMobile.value ? NScrollbar : "div");
const pageScrollClass = computed(() => isMobile.value ? "picture-page-scroll" : "picture-page-static");

interface FolderNode {
    folder: PictureFolder;
    children: FolderNode[] | null;
    expanded: boolean;
    loading: boolean;
}

const rootNode = ref<FolderNode | null>(null);
const folderMap = ref<Record<number, FolderNode>>({});
const treeVersion = ref(0);
const currentFolderId = ref<number | null>(null);
const treeLoading = ref(false);
const rootError = ref("");

const files = ref<PictureFile[]>([]);
const filesLoading = ref(false);
const currentPage = ref(1);
const pageInput = ref("1");
const pageSize = ref(40);
const totalItems = ref(0);
const searchQuery = ref("");
const sortBy = ref<PictureSortBy>("name");
const sortOrder = ref<PictureSortOrder>("asc");

const SORT_OPTIONS: { value: PictureSortBy; label: string; icon: string }[] = [
    { value: "name", label: "名称", icon: "material-symbols:sort-by-alpha-rounded" },
    { value: "takenTime", label: "拍摄", icon: "material-symbols:photo-camera-rounded" },
    { value: "lastModifiedTime", label: "修改", icon: "material-symbols:update-rounded" }
];

const selectedFileIds = ref<Record<number, boolean>>({});
const focusedFileId = ref<number | null>(null);
const focusedFile = ref<PictureFile | null>(null);
const focusedDetail = ref<PictureFileDetail | null>(null);
const detailLoading = ref(false);

const thumbUrlMap = ref<Record<string, string>>({});
const thumbErrorMap = ref<Record<string, boolean>>({});
const contentUrlMap = ref<Record<number, string>>({});
const contentErrorMap = ref<Record<number, boolean>>({});
const detailPreviewUrl = ref<string>("");
const lightboxUrl = ref<string>("");
const lightboxLoading = ref(false);

const lightboxVisible = ref(false);
const lightboxIndex = ref(0);
const lightboxScale = ref(1);
const lightboxX = ref(0);
const lightboxY = ref(0);
const lightboxDragging = ref(false);
let lightboxDragStartX = 0;
let lightboxDragStartY = 0;
let lightboxDragOriginX = 0;
let lightboxDragOriginY = 0;
let lockedScrollContainer: HTMLElement | null = null;
const LIGHTBOX_MIN_SCALE = 0.2;
const LIGHTBOX_MAX_SCALE = 5;
const LIGHTBOX_ZOOM_STEP = 1.25;
const LIGHTBOX_DEFAULT_SCALE = 1;

const folderModalVisible = ref(false);
const folderModalMode = ref<"create" | "rename">("create");
const folderModalEditingId = ref<number | null>(null);
const folderModalParentId = ref<number | null>(null);
const folderFormName = ref("");
const folderSubmitting = ref(false);

const moveModalVisible = ref(false);
const moveModalMode = ref<"folder" | "files">("folder");
const moveModalTargetId = ref<number | null>(null);
const moveModalSubjectId = ref<number | null>(null);
const moveModalFileIds = ref<number[]>([]);
const moveSubmitting = ref(false);

const fileRenameModalVisible = ref(false);
const fileRenameId = ref<number | null>(null);
const fileRenameName = ref("");
const fileRenameOriginalExt = ref("");
const fileRenameSubmitting = ref(false);

const illustrationModalVisible = ref(false);
const pictureIllustrations = ref<PictureIllustration[]>([]);
const pictureIllustrationsLoading = ref(false);
const illustrationStyles = ref<PictureIllustrationStyle[]>([]);
const illustrationStylesLoading = ref(false);
const illustrationFileId = ref<number | null>(null);
const illustrationFileName = ref("");
const illustrationSelectedStyle = ref("");
const illustrationStatus = ref<PictureIllustrationStatus | null>(null);
const illustrationLoading = ref(false);
const illustrationResultUrl = ref("");
const hasExistingSelectedIllustration = computed(() => Boolean(findExistingPictureIllustration(illustrationSelectedStyle.value)));
let illustrationPendingTimer: ReturnType<typeof setTimeout> | null = null;

const deleteModalVisible = ref(false);
const deleteMode = ref<"folder" | "files">("folder");
const deleteFolderId = ref<number | null>(null);
const deleteFolderName = ref("");
const deleteFolderRecursive = ref(false);
const deleteFileIds = ref<number[]>([]);
const deleteSubmitting = ref(false);

let searchTimer: ReturnType<typeof setTimeout> | null = null;

const globalSearchVisible = ref(false);
const globalSearchQuery = ref("");
const globalSearchResults = ref<PictureSearchItem[]>([]);
const globalSearchLoading = ref(false);
const globalSearchTotal = ref(0);
const globalSearchInputRef = ref<{ focus: () => void } | null>(null);
let globalSearchTimer: ReturnType<typeof setTimeout> | null = null;

const visibleTreeNodes = computed<{ node: FolderNode; depth: number }[]>(() => {
    void treeVersion.value;
    if (!rootNode.value) return [];
    const result: { node: FolderNode; depth: number }[] = [];
    const walk = (node: FolderNode, depth: number) => {
        result.push({ node, depth });
        if (node.expanded && node.children) {
            for (const child of node.children) walk(child, depth + 1);
        }
    };
    for (const child of rootNode.value.children ?? []) walk(child, 0);
    return result;
});

const currentFolder = computed<PictureFolder | null>(() => {
    if (currentFolderId.value === null) return null;
    return folderMap.value[currentFolderId.value]?.folder ?? null;
});

const currentPath = computed<PictureFolder[]>(() => {
    if (currentFolderId.value === null) return [];
    const path: PictureFolder[] = [];
    let node = folderMap.value[currentFolderId.value];
    while (node) {
        if (!node.folder.isRoot) {
            path.unshift(node.folder);
        }
        const parentId = node.folder.parentId;
        node = parentId ? folderMap.value[parentId] : null;
    }
    return path;
});

const breadcrumbText = computed(() => {
    const parts = currentPath.value.map(f => f.name);
    return parts.length ? parts.join(" / ") : "照片";
});

const totalPages = computed(() => Math.max(1, Math.ceil(totalItems.value / pageSize.value)));
const canPrevPage = computed(() => currentPage.value > 1);
const canNextPage = computed(() => currentPage.value < totalPages.value);

const selectedCount = computed(() => Object.values(selectedFileIds.value).filter(Boolean).length);
const hasSelection = computed(() => selectedCount.value > 0);
const allPageSelected = computed(() => files.value.length > 0 && files.value.every(f => selectedFileIds.value[f.id]));

const lightboxFile = computed<PictureFile | null>(() => files.value[lightboxIndex.value] ?? null);
const hasFocusedFile = computed(() => focusedFileId.value !== null && focusedFile.value !== null);

const lightboxImageStyle = computed(() => ({
    transform: `translate(${lightboxX.value}px, ${lightboxY.value}px) scale(${lightboxScale.value})`,
    cursor: lightboxDragging.value ? "grabbing" : "grab",
    transition: lightboxDragging.value ? "none" : "transform 0.18s ease"
}));
const lightboxCanZoomIn = computed(() => lightboxScale.value < LIGHTBOX_MAX_SCALE - 0.001);
const lightboxCanZoomOut = computed(() => lightboxScale.value > LIGHTBOX_MIN_SCALE + 0.001);
const lightboxCanReset = computed(() =>
    Math.abs(lightboxScale.value - 1) > 0.001
    || Math.abs(lightboxX.value) > 0.5
    || Math.abs(lightboxY.value) > 0.5
);
const lightboxZoomText = computed(() => `${Math.round(lightboxScale.value * 100)}%`);

const focusVeilStyle = computed(() => {
    if (!focusedFileId.value) return {};
    const url = thumbUrlMap.value[`${focusedFileId.value}:512`]
        || thumbUrlMap.value[`${focusedFileId.value}:256`];
    if (!url) return {};
    return { "--focus-veil": `url('${url}')` };
});

function setLightboxScrollLock(locked: boolean): void {
    if (typeof document === "undefined") return;
    if (locked) {
        lockedScrollContainer = document.querySelector(".mc-content");
        lockedScrollContainer?.classList.add("picture-lightbox-scroll-lock");
        return;
    }
    lockedScrollContainer?.classList.remove("picture-lightbox-scroll-lock");
    lockedScrollContainer = null;
}

const moveTargetCandidates = computed<{ node: FolderNode; depth: number }[]>(() => {
    const subjectId = moveModalMode.value === "folder" ? moveModalSubjectId.value : null;
    const subjectPath = subjectId ? folderMap.value[subjectId]?.folder.relativePath ?? null : null;
    const subjectNode = subjectId ? folderMap.value[subjectId] : null;
    const candidates: { node: FolderNode; depth: number }[] = [];
    if (rootNode.value && subjectNode?.folder.parentId !== rootNode.value.folder.id) {
        candidates.push({ node: rootNode.value, depth: 0 });
    }
    candidates.push(...visibleTreeNodes.value.filter(({ node }) => {
        if (subjectId === null) return true;
        if (node.folder.id === subjectId) return false;
        if (subjectPath && node.folder.relativePath) {
            if (node.folder.relativePath === subjectPath) return false;
            if (node.folder.relativePath.startsWith(subjectPath + "/")) return false;
        }
        return true;
    }));
    return candidates;
});

function formatFileSize(size: number | null | undefined): string {
    if (size === null || size === undefined || Number.isNaN(size)) return "--";
    if (size === 0) return "0 B";
    const units = ["B", "KB", "MB", "GB", "TB"];
    let index = 0;
    let value = size;
    while (value >= 1024 && index < units.length - 1) {
        value /= 1024;
        index += 1;
    }
    return `${value.toFixed(value >= 10 ? 1 : 2)} ${units[index]}`;
}

function formatDate(value: string | null | undefined): string {
    if (!value) return "--";
    const date = new Date(String(value).replace(" ", "T"));
    if (Number.isNaN(date.getTime())) return String(value);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatGps(value: number | null | undefined): string {
    if (value === null || value === undefined || Number.isNaN(value)) return "--";
    return Number(value).toFixed(6);
}

function gpsText(meta: PictureMetadata | null | undefined): string {
    if (!meta) return "--";
    const lat = meta.gpsLatitude;
    const lon = meta.gpsLongitude;
    if (lat === null || lat === undefined || lon === null || lon === undefined) return "--";
    return `${formatGps(lat)}, ${formatGps(lon)}`;
}

function gpsMapUrl(meta: PictureMetadata | null | undefined): string {
    if (!meta) return "";
    const lat = meta.gpsLatitude;
    const lon = meta.gpsLongitude;
    if (lat === null || lat === undefined || lon === null || lon === undefined) return "";
    return `https://www.google.com/maps?q=${formatGps(lat)},${formatGps(lon)}`;
}

function thumbKey(fileId: number, size: number): string {
    return `${fileId}:${size}`;
}

async function ensureThumb(fileId: number, size: number): Promise<string> {
    const key = thumbKey(fileId, size);
    if (thumbUrlMap.value[key]) return thumbUrlMap.value[key];
    if (thumbErrorMap.value[key]) return "";
    try {
        const blob = await fetchAuthBlob(pictureThumbnailUrl(fileId, size));
        const url = URL.createObjectURL(blob);
        thumbUrlMap.value[key] = url;
        return url;
    } catch (error) {
        console.error(error);
        thumbErrorMap.value[key] = true;
        return "";
    }
}

async function ensureContent(fileId: number): Promise<string> {
    if (contentUrlMap.value[fileId]) return contentUrlMap.value[fileId];
    if (contentErrorMap.value[fileId]) return "";
    try {
        const blob = await fetchAuthBlob(pictureContentUrl(fileId));
        const url = URL.createObjectURL(blob);
        contentUrlMap.value[fileId] = url;
        return url;
    } catch (error) {
        console.error(error);
        contentErrorMap.value[fileId] = true;
        return "";
    }
}

function registerFolderNode(node: FolderNode): void {
    folderMap.value[node.folder.id] = node;
}

function bumpTreeVersion(): void {
    treeVersion.value += 1;
}

async function loadChildren(node: FolderNode): Promise<void> {
    if (node.children !== null) return;
    node.loading = true;
    try {
        const children = await listPictureChildFoldersApi(node.folder.id);
        const childNodes: FolderNode[] = (Array.isArray(children) ? children : []).map(folder => {
            const child: FolderNode = { folder, children: null, expanded: false, loading: false };
            registerFolderNode(child);
            return child;
        });
        node.children = childNodes;
        bumpTreeVersion();
    } catch (error) {
        console.error(error);
        node.children = [];
        bumpTreeVersion();
    } finally {
        node.loading = false;
    }
}

async function toggleExpand(node: FolderNode): Promise<void> {
    if (node.expanded) {
        node.expanded = false;
        bumpTreeVersion();
        return;
    }
    if (node.children === null) {
        await loadChildren(node);
    }
    node.expanded = true;
    bumpTreeVersion();
}

async function selectFolder(node: FolderNode): Promise<void> {
    currentFolderId.value = node.folder.id;
    currentPage.value = 1;
    searchQuery.value = "";
    if (!node.expanded) {
        if (node.children === null) await loadChildren(node);
        node.expanded = true;
        bumpTreeVersion();
    }
    await loadFiles();
}

async function loadFiles(): Promise<void> {
    if (currentFolderId.value === null) return;
    filesLoading.value = true;
    try {
        const params: PicturePageQuery = {
            page: currentPage.value,
            pageSize: pageSize.value,
            sortBy: sortBy.value,
            sortOrder: sortOrder.value
        };
        const query = searchQuery.value.trim();
        if (query) params.query = query;
        const result = await pagePictureFilesApi(currentFolderId.value, params);
        files.value = Array.isArray(result.records) ? result.records : [];
        totalItems.value = Number(result.total) || 0;
        selectedFileIds.value = {};
        void loadGridThumbnails();
    } catch (error) {
        files.value = [];
        totalItems.value = 0;
        console.error(error);
    } finally {
        filesLoading.value = false;
    }
}

async function loadGridThumbnails(): Promise<void> {
    const list = files.value;
    if (list.length === 0) return;
    await Promise.all(list.map(file => ensureThumb(file.id, 256)));
}

function handleSearch(): void {
    if (searchTimer) {
        clearTimeout(searchTimer);
        searchTimer = null;
    }
    currentPage.value = 1;
    loadFiles();
}

function clearSearch(): void {
    searchQuery.value = "";
    handleSearch();
}

function openGlobalSearch(): void {
    globalSearchVisible.value = true;
    void nextTick(() => {
        globalSearchInputRef.value?.focus?.();
    });
}

function closeGlobalSearch(): void {
    globalSearchVisible.value = false;
}

async function runGlobalSearch(): Promise<void> {
    const query = globalSearchQuery.value.trim();
    if (!query) {
        globalSearchResults.value = [];
        globalSearchTotal.value = 0;
        return;
    }
    globalSearchLoading.value = true;
    try {
        const result = await searchPictureApi({ query, topK: 30, scoreThreshold: 0.3 });
        globalSearchResults.value = Array.isArray(result.records) ? result.records : [];
        globalSearchTotal.value = Number(result.total) || 0;
        void Promise.all(globalSearchResults.value.map(item => ensureThumb(item.file.id, 256)));
    } catch (error) {
        console.error(error);
        globalSearchResults.value = [];
        globalSearchTotal.value = 0;
    } finally {
        globalSearchLoading.value = false;
    }
}

function clearGlobalSearch(): void {
    globalSearchQuery.value = "";
    globalSearchResults.value = [];
    globalSearchTotal.value = 0;
    if (globalSearchTimer) {
        clearTimeout(globalSearchTimer);
        globalSearchTimer = null;
    }
}

function folderPathFromFile(file: PictureFile): string {
    const parts = (file.relativePath || "").split("/");
    parts.pop();
    return parts.length ? parts.join(" / ") : "根目录";
}

async function navigateToFileFolder(file: PictureFile): Promise<void> {
    if (!rootNode.value) return;
    const segments = (file.relativePath || "").split("/");
    segments.pop();
    let current = rootNode.value;
    if (current.children === null) await loadChildren(current);
    current.expanded = true;
    bumpTreeVersion();
    for (const seg of segments) {
        if (current.children === null) await loadChildren(current);
        const next = (current.children ?? []).find(c => c.folder.name === seg);
        if (!next) break;
        next.expanded = true;
        bumpTreeVersion();
        current = next;
    }
    currentFolderId.value = file.folderId;
    searchQuery.value = "";
    selectedFileIds.value = {};
    currentPage.value = 1;
    await locateFilePage(file.id, file);
}

function sortKeyOf(file: PictureFile): string {
    switch (sortBy.value) {
        case "takenTime": return file.takenTime ?? "";
        case "lastModifiedTime": return file.lastModifiedTime ?? "";
        default: return file.filename ?? "";
    }
}

function compareKey(a: string, b: string): number {
    if (a < b) return -1;
    if (a > b) return 1;
    return 0;
}

async function locateFilePage(fileId: number, targetFile: PictureFile): Promise<void> {
    if (currentFolderId.value === null) return;
    const size = pageSize.value;
    const asc = sortOrder.value === "asc";
    const targetKey = sortKeyOf(targetFile);

    const fetchPage = async (page: number): Promise<PictureFile[]> => {
        const res = await pagePictureFilesApi(currentFolderId.value!, {
            page,
            pageSize: size,
            sortBy: sortBy.value,
            sortOrder: sortOrder.value
        });
        totalItems.value = Number(res.total) || totalItems.value;
        return Array.isArray(res.records) ? res.records : [];
    };

    const contains = (records: PictureFile[]): boolean =>
        records.findIndex(f => f.id === fileId) >= 0;

    filesLoading.value = true;
    try {
        const firstRecords = await fetchPage(1);
        const total = totalItems.value;
        const totalPages = Math.max(1, Math.ceil(total / size));

        let chosenPage = 1;
        if (contains(firstRecords)) {
            chosenPage = 1;
        } else if (totalPages > 1) {
            let lo = 1;
            let hi = totalPages;
            let resolved = false;
            while (lo <= hi && !resolved) {
                const mid = Math.floor((lo + hi) / 2);
                const records = await fetchPage(mid);
                if (records.length === 0) {
                    hi = mid - 1;
                    continue;
                }
                if (contains(records)) {
                    chosenPage = mid;
                    resolved = true;
                    break;
                }
                const firstKey = sortKeyOf(records[0]);
                const lastKey = sortKeyOf(records[records.length - 1]);
                let dir: number;
                if (asc) {
                    dir = compareKey(targetKey, firstKey) < 0 ? -1
                        : compareKey(targetKey, lastKey) > 0 ? 1 : 0;
                } else {
                    dir = compareKey(targetKey, firstKey) > 0 ? -1
                        : compareKey(targetKey, lastKey) < 0 ? 1 : 0;
                }
                if (dir === 0) {
                    for (let d = 1; d <= 3 && !resolved; d++) {
                        for (const p of [mid - d, mid + d]) {
                            if (p < 1 || p > totalPages) continue;
                            const r = await fetchPage(p);
                            if (contains(r)) {
                                chosenPage = p;
                                resolved = true;
                                break;
                            }
                        }
                    }
                    break;
                } else if (dir < 0) {
                    hi = mid - 1;
                } else {
                    lo = mid + 1;
                }
            }
        }

        const finalRecords = await fetchPage(chosenPage);
        currentPage.value = chosenPage;
        files.value = finalRecords;
        selectedFileIds.value = {};
        void loadGridThumbnails();
    } catch (error) {
        files.value = [];
        console.error(error);
    } finally {
        filesLoading.value = false;
    }
}

async function openSearchResult(item: PictureSearchItem): Promise<void> {
    closeGlobalSearch();
    await navigateToFileFolder(item.file);
    await focusFile(item.file);
}

function handlePageChange(page: number): void {
    currentPage.value = Math.min(Math.max(1, page), totalPages.value);
    loadFiles();
}

function handlePageInputSubmit(): void {
    const page = Number.parseInt(pageInput.value, 10);
    if (!Number.isFinite(page)) {
        pageInput.value = String(currentPage.value);
        return;
    }
    handlePageChange(page);
}

function toggleSortBy(value: PictureSortBy): void {
    if (sortBy.value === value) return;
    sortBy.value = value;
    currentPage.value = 1;
    loadFiles();
}

function toggleSortOrder(): void {
    sortOrder.value = sortOrder.value === "asc" ? "desc" : "asc";
    currentPage.value = 1;
    loadFiles();
}

function toggleFileSelection(file: PictureFile, event?: MouseEvent): void {
    if (event) event.stopPropagation();
    const map = { ...selectedFileIds.value };
    if (map[file.id]) {
        delete map[file.id];
    } else {
        map[file.id] = true;
    }
    selectedFileIds.value = map;
}

function toggleSelectAllPage(): void {
    const map = { ...selectedFileIds.value };
    if (allPageSelected.value) {
        for (const file of files.value) delete map[file.id];
    } else {
        for (const file of files.value) map[file.id] = true;
    }
    selectedFileIds.value = map;
}

function clearSelection(): void {
    selectedFileIds.value = {};
}

async function focusFile(file: PictureFile): Promise<void> {
    if (focusedFileId.value === file.id) return;
    focusedFileId.value = file.id;
    focusedFile.value = file;
    focusedDetail.value = null;
    detailPreviewUrl.value = "";
    detailLoading.value = true;
    try {
        const [detail] = await Promise.all([
            getPictureFileDetailApi(file.id),
            ensureThumb(file.id, 1024)
        ]);
        focusedDetail.value = detail;
        detailPreviewUrl.value = thumbUrlMap.value[thumbKey(file.id, 1024)] || "";
    } catch (error) {
        console.error(error);
    } finally {
        detailLoading.value = false;
    }
}

async function openLightbox(file: PictureFile, index: number): Promise<void> {
    lightboxIndex.value = index;
    lightboxVisible.value = true;
    resetLightboxTransform();
    await focusFile(file);
    await loadLightboxContent(file);
}

async function loadLightboxContent(file: PictureFile): Promise<void> {
    lightboxLoading.value = true;
    lightboxUrl.value = "";
    try {
        const url = await ensureContent(file.id);
        lightboxUrl.value = url;
    } finally {
        lightboxLoading.value = false;
    }
}

async function lightboxShift(delta: number): Promise<void> {
    if (files.value.length === 0) return;
    const next = (lightboxIndex.value + delta + files.value.length) % files.value.length;
    lightboxIndex.value = next;
    resetLightboxTransform();
    const file = files.value[next];
    if (!file) return;
    await focusFile(file);
    await loadLightboxContent(file);
}

function closeLightbox(): void {
    lightboxVisible.value = false;
    lightboxUrl.value = "";
    resetLightboxTransform();
}

function clampLightboxScale(value: number): number {
    return Math.min(LIGHTBOX_MAX_SCALE, Math.max(LIGHTBOX_MIN_SCALE, Number(value.toFixed(3))));
}

function resetLightboxTransform(): void {
    lightboxScale.value = 1;
    lightboxX.value = 0;
    lightboxY.value = 0;
    lightboxDragging.value = false;
}

function lightboxZoomIn(): void {
    lightboxScale.value = clampLightboxScale(lightboxScale.value * LIGHTBOX_ZOOM_STEP);
}

function lightboxZoomOut(): void {
    const next = clampLightboxScale(lightboxScale.value / LIGHTBOX_ZOOM_STEP);
    lightboxScale.value = next;
    if (next <= LIGHTBOX_MIN_SCALE + 0.001) {
        lightboxX.value = 0;
        lightboxY.value = 0;
    }
}

function lightboxZoomReset(): void {
    resetLightboxTransform();
}

function onLightboxPointerDown(e: PointerEvent): void {
    if (!lightboxUrl.value) return;
    lightboxDragging.value = true;
    lightboxDragStartX = e.clientX;
    lightboxDragStartY = e.clientY;
    lightboxDragOriginX = lightboxX.value;
    lightboxDragOriginY = lightboxY.value;
    (e.target as Element).setPointerCapture?.(e.pointerId);
}

function onLightboxPointerMove(e: PointerEvent): void {
    if (!lightboxDragging.value) return;
    lightboxX.value = lightboxDragOriginX + (e.clientX - lightboxDragStartX);
    lightboxY.value = lightboxDragOriginY + (e.clientY - lightboxDragStartY);
}

function onLightboxPointerUp(e: PointerEvent): void {
    if (!lightboxDragging.value) return;
    lightboxDragging.value = false;
    (e.target as Element).releasePointerCapture?.(e.pointerId);
}

async function downloadFocusedFile(): Promise<void> {
    if (!focusedFile.value) return;
    try {
        const url = await ensureContent(focusedFile.value.id);
        if (!url) {
            window.$message?.error?.("图片加载失败");
            return;
        }
        const a = document.createElement("a");
        a.href = url;
        a.download = focusedFile.value.filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    } catch (error) {
        console.error(error);
        window.$message?.error?.("下载失败");
    }
}

function openCreateFolderModal(): void {
    folderModalMode.value = "create";
    folderModalEditingId.value = null;
    folderModalParentId.value = currentFolderId.value;
    folderFormName.value = "";
    folderModalVisible.value = true;
}

function openRenameFolderModal(node: FolderNode, event?: MouseEvent): void {
    if (event) event.stopPropagation();
    if (node.folder.isRoot) return;
    folderModalMode.value = "rename";
    folderModalEditingId.value = node.folder.id;
    folderFormName.value = node.folder.name;
    folderModalVisible.value = true;
}

async function submitFolderModal(): Promise<void> {
    const name = folderFormName.value.trim();
    if (!name) {
        window.$message?.warning?.("请输入文件夹名称");
        return;
    }
    if (/[\\/:*?"<>|]/.test(name)) {
        window.$message?.warning?.("名称包含非法字符");
        return;
    }
    folderSubmitting.value = true;
    try {
        if (folderModalMode.value === "create" && folderModalParentId.value !== null) {
            await createPictureFolderApi({ parentFolderId: folderModalParentId.value, name });
            await reloadFolderChildren(folderModalParentId.value);
            window.$message?.success?.("文件夹已创建");
        } else if (folderModalMode.value === "rename" && folderModalEditingId.value !== null) {
            const parentId = folderMap.value[folderModalEditingId.value]?.folder.parentId ?? null;
            await renamePictureFolderApi(folderModalEditingId.value, { name });
            await reloadFolderChildren(parentId);
            window.$message?.success?.("文件夹已重命名");
        }
        folderModalVisible.value = false;
    } catch (error) {
        console.error(error);
    } finally {
        folderSubmitting.value = false;
    }
}

function openMoveFolderModal(node: FolderNode, event?: MouseEvent): void {
    if (event) event.stopPropagation();
    if (node.folder.isRoot) return;
    moveModalMode.value = "folder";
    moveModalSubjectId.value = node.folder.id;
    moveModalTargetId.value = null;
    moveModalFileIds.value = [];
    moveModalVisible.value = true;
}

function openMoveFilesModal(): void {
    const ids = Object.keys(selectedFileIds.value)
        .filter(id => selectedFileIds.value[Number(id)])
        .map(Number);
    if (ids.length === 0) {
        window.$message?.info?.("请先选择图片");
        return;
    }
    moveModalMode.value = "files";
    moveModalFileIds.value = ids;
    moveModalSubjectId.value = null;
    moveModalTargetId.value = null;
    moveModalVisible.value = true;
}

function pickMoveTarget(node: FolderNode): void {
    moveModalTargetId.value = node.folder.id;
}

async function submitMoveModal(): Promise<void> {
    if (moveModalTargetId.value === null) {
        window.$message?.warning?.("请选择目标文件夹");
        return;
    }
    moveSubmitting.value = true;
    try {
        if (moveModalMode.value === "folder" && moveModalSubjectId.value !== null) {
            const oldParentId = folderMap.value[moveModalSubjectId.value]?.folder.parentId ?? null;
            const newParentId = moveModalTargetId.value;
            await movePictureFolderApi(moveModalSubjectId.value, { targetParentFolderId: newParentId });
            await reloadFolderChildren(oldParentId);
            await reloadFolderChildren(newParentId);
            window.$message?.success?.("文件夹已移动");
        } else if (moveModalMode.value === "files") {
            await movePictureFilesApi({ fileIds: moveModalFileIds.value, targetFolderId: moveModalTargetId.value });
            clearSelection();
            await loadFiles();
            window.$message?.success?.("图片已移动");
        }
        moveModalVisible.value = false;
    } catch (error) {
        console.error(error);
    } finally {
        moveSubmitting.value = false;
    }
}

function openDeleteFolderModal(node: FolderNode, event?: MouseEvent): void {
    if (event) event.stopPropagation();
    if (node.folder.isRoot) return;
    deleteMode.value = "folder";
    deleteFolderId.value = node.folder.id;
    deleteFolderName.value = node.folder.name;
    deleteFolderRecursive.value = false;
    deleteFileIds.value = [];
    deleteModalVisible.value = true;
}

function openDeleteFilesModal(): void {
    const ids = Object.keys(selectedFileIds.value)
        .filter(id => selectedFileIds.value[Number(id)])
        .map(Number);
    if (ids.length === 0) {
        window.$message?.info?.("请先选择图片");
        return;
    }
    deleteMode.value = "files";
    deleteFileIds.value = ids;
    deleteFolderId.value = null;
    deleteModalVisible.value = true;
}

async function submitDeleteModal(): Promise<void> {
    deleteSubmitting.value = true;
    try {
        if (deleteMode.value === "folder" && deleteFolderId.value !== null) {
            const deletedId = deleteFolderId.value;
            const parentId = folderMap.value[deletedId]?.folder.parentId ?? null;
            const currentIsInside = currentFolderId.value !== null
                && isAncestorOrSelf(deletedId, currentFolderId.value);
            await deletePictureFolderApi(deletedId, deleteFolderRecursive.value);
            await reloadFolderChildren(parentId);
            if (currentIsInside) {
                currentFolderId.value = rootNode.value?.folder.id ?? null;
                currentPage.value = 1;
                await loadFiles();
            }
            window.$message?.success?.("文件夹已删除");
        } else if (deleteMode.value === "files") {
            await deletePictureFilesApi({ fileIds: deleteFileIds.value });
            clearSelection();
            if (focusedFileId.value && deleteFileIds.value.includes(focusedFileId.value)) {
                focusedFileId.value = null;
                focusedFile.value = null;
                focusedDetail.value = null;
                detailPreviewUrl.value = "";
            }
            await loadFiles();
            window.$message?.success?.("图片已删除");
        }
        deleteModalVisible.value = false;
    } catch (error) {
        console.error(error);
    } finally {
        deleteSubmitting.value = false;
    }
}

function openFileRenameModal(file: PictureFile, event?: MouseEvent): void {
    if (event) event.stopPropagation();
    fileRenameId.value = file.id;
    const dot = file.filename.lastIndexOf(".");
    if (dot > 0) {
        fileRenameName.value = file.filename.slice(0, dot);
        fileRenameOriginalExt.value = file.filename.slice(dot);
    } else {
        fileRenameName.value = file.filename;
        fileRenameOriginalExt.value = "";
    }
    fileRenameModalVisible.value = true;
}

async function submitFileRenameModal(): Promise<void> {
    const name = fileRenameName.value.trim();
    if (!name) {
        window.$message?.warning?.("请输入文件名");
        return;
    }
    if (/[\\/:*?"<>|]/.test(name)) {
        window.$message?.warning?.("名称包含非法字符");
        return;
    }
    fileRenameSubmitting.value = true;
    try {
        const finalName = fileRenameOriginalExt.value ? name + fileRenameOriginalExt.value : name;
        await renamePictureFileApi(fileRenameId.value!, { filename: finalName });
        window.$message?.success?.("图片已重命名");
        fileRenameModalVisible.value = false;
        await loadFiles();
        if (focusedFileId.value === fileRenameId.value && focusedFile.value) {
            focusedFile.value = { ...focusedFile.value, filename: finalName };
        }
    } catch (error) {
        console.error(error);
    } finally {
        fileRenameSubmitting.value = false;
    }
}

async function ensureIllustrationStyles(): Promise<void> {
    if (illustrationStyles.value.length > 0 || illustrationStylesLoading.value) {
        return;
    }
    illustrationStylesLoading.value = true;
    try {
        const styles = await listPictureIllustrationStylesApi();
        illustrationStyles.value = Array.isArray(styles) ? styles : [];
        if (!illustrationSelectedStyle.value && illustrationStyles.value[0]) {
            illustrationSelectedStyle.value = illustrationStyles.value[0].name;
        }
    } catch (error) {
        console.error(error);
        window.$message?.error?.("加载生图风格失败");
    } finally {
        illustrationStylesLoading.value = false;
    }
}

function findExistingPictureIllustration(style: string): PictureIllustration | null {
    const normalizedStyle = style.trim().toUpperCase();
    if (!normalizedStyle) {
        return null;
    }
    return pictureIllustrations.value.find((illustration) =>
        String(illustration.style || "").trim().toUpperCase() === normalizedStyle
        && Boolean(illustration.url?.trim())
    ) ?? null;
}

function applyExistingPictureIllustration(): void {
    const existing = findExistingPictureIllustration(illustrationSelectedStyle.value);
    if (existing) {
        if (illustrationFileId.value !== null) {
            clearPictureIllustrationPending(illustrationFileId.value);
        }
        illustrationStatus.value = "SUCCESS";
        illustrationLoading.value = false;
        illustrationResultUrl.value = existing.url;
        return;
    }
    if (illustrationLoading.value) {
        return;
    }
    illustrationStatus.value = null;
    illustrationResultUrl.value = "";
}

async function loadPictureIllustrations(fileId: number): Promise<void> {
    pictureIllustrationsLoading.value = true;
    try {
        const illustrations = await listPictureIllustrationsApi(fileId);
        pictureIllustrations.value = Array.isArray(illustrations) ? illustrations : [];
        applyExistingPictureIllustration();
    } catch (error) {
        console.error(error);
        pictureIllustrations.value = [];
    } finally {
        pictureIllustrationsLoading.value = false;
    }
}

function showPictureIllustrationGenerating(fileId: number, style: string, filename = ""): void {
    illustrationFileId.value = fileId;
    illustrationFileName.value = filename || illustrationFileName.value || `图片 #${fileId}`;
    illustrationSelectedStyle.value = style || illustrationSelectedStyle.value;
    illustrationStatus.value = "GENERATING";
    illustrationLoading.value = true;
    illustrationResultUrl.value = "";
    illustrationModalVisible.value = true;
}

function completePictureIllustrationSuccess(fileId: number, result: string | null): void {
    clearPictureIllustrationPendingTimer();
    clearPictureIllustrationPending(fileId);
    illustrationFileId.value = fileId;
    illustrationStatus.value = "SUCCESS";
    illustrationLoading.value = false;
    illustrationResultUrl.value = result || "";
    illustrationModalVisible.value = true;
    if (result) {
        const exists = findExistingPictureIllustration(illustrationSelectedStyle.value);
        if (!exists) {
            const style = illustrationStyles.value.find(item => item.name === illustrationSelectedStyle.value);
            pictureIllustrations.value = [
                ...pictureIllustrations.value,
                {
                    style: illustrationSelectedStyle.value,
                    styleDisplayName: style?.displayName || illustrationSelectedStyle.value,
                    url: result,
                    prompt: null,
                    createTime: null
                }
            ];
        }
    }
    if (result) {
        window.$message?.success?.("AI 生图完成");
    }
}

function completePictureIllustrationFailed(fileId: number): void {
    clearPictureIllustrationPendingTimer();
    clearPictureIllustrationPending(fileId);
    illustrationFileId.value = fileId;
    illustrationStatus.value = "FAILED";
    illustrationLoading.value = false;
    illustrationModalVisible.value = true;
    window.$message?.error?.("AI 生图失败");
}

function clearPictureIllustrationPendingTimer(): void {
    if (illustrationPendingTimer) {
        clearTimeout(illustrationPendingTimer);
        illustrationPendingTimer = null;
    }
}

function schedulePictureIllustrationPendingTimeout(fileId: number): boolean {
    clearPictureIllustrationPendingTimer();
    const pending = getPendingPictureIllustration(fileId);
    if (!pending) {
        return false;
    }
    const remainingMs = getPictureIllustrationPendingRemainingMs(pending);
    if (remainingMs <= 0) {
        completePictureIllustrationFailed(fileId);
        return false;
    }
    illustrationPendingTimer = setTimeout(() => {
        if (getPendingPictureIllustration(fileId)?.requestId === pending.requestId) {
            completePictureIllustrationFailed(fileId);
        }
    }, remainingMs);
    return true;
}

async function openPictureIllustrationModal(file: PictureFile): Promise<void> {
    illustrationFileId.value = file.id;
    illustrationFileName.value = file.filename;
    illustrationStatus.value = null;
    illustrationResultUrl.value = "";
    pictureIllustrations.value = [];
    const pending = getPendingPictureIllustration(file.id);
    if (pending) {
        if (!schedulePictureIllustrationPendingTimeout(file.id)) {
            return;
        }
        showPictureIllustrationGenerating(file.id, pending.style, file.filename);
    } else {
        illustrationLoading.value = false;
        illustrationModalVisible.value = true;
    }
    await Promise.all([
        ensureIllustrationStyles(),
        loadPictureIllustrations(file.id)
    ]);
}

function closePictureIllustrationModal(): void {
    if (illustrationLoading.value) {
        return;
    }
    illustrationModalVisible.value = false;
}

async function submitPictureIllustration(): Promise<void> {
    if (illustrationFileId.value === null) {
        window.$message?.warning?.("请先选择图片");
        return;
    }
    if (!illustrationSelectedStyle.value) {
        window.$message?.warning?.("请选择生图风格");
        return;
    }

    const fileId = illustrationFileId.value;
    const style = illustrationSelectedStyle.value;
    const requestId = createIllustrationRequestId();
    markPictureIllustrationPending(fileId, requestId, style);
    schedulePictureIllustrationPendingTimeout(fileId);
    showPictureIllustrationGenerating(fileId, style, illustrationFileName.value);
    try {
        const result = await generatePictureIllustrationApi(fileId, requestId, style);
        if (result && result.trim()) {
            completePictureIllustrationSuccess(fileId, result);
        }
    } catch (error) {
        console.error(error);
        completePictureIllustrationFailed(fileId);
    }
}

function handlePictureIllustrationWsMessage(message: PictureIllustrationWsMessage): void {
    const pending = getPendingPictureIllustration(message.fileId);
    if (!pending || !isPictureIllustrationMessageForPending(message)) {
        return;
    }
    if (message.status === "GENERATING") {
        showPictureIllustrationGenerating(message.fileId, pending?.style || illustrationSelectedStyle.value, illustrationFileName.value);
        return;
    }
    if (message.status === "SUCCESS") {
        completePictureIllustrationSuccess(message.fileId, message.result);
        return;
    }
    completePictureIllustrationFailed(message.fileId);
}

function restorePendingPictureIllustration(): void {
    const pending = getAnyPendingPictureIllustration();
    if (!pending) {
        return;
    }
    if (!schedulePictureIllustrationPendingTimeout(pending.fileId)) {
        return;
    }
    nextTick(() => {
        showPictureIllustrationGenerating(pending.fileId, pending.style);
        Promise.all([
            ensureIllustrationStyles(),
            loadPictureIllustrations(pending.fileId)
        ]);
    });
}

async function reloadFolderChildren(folderId: number | null): Promise<void> {
    if (folderId === null) return;
    const node = folderMap.value[folderId];
    if (!node) return;
    node.children = null;
    node.expanded = true;
    await loadChildren(node);
    node.expanded = true;
    bumpTreeVersion();
}

function isAncestorOrSelf(candidateParentId: number, folderId: number): boolean {
    let node = folderMap.value[folderId];
    while (node) {
        if (node.folder.id === candidateParentId) return true;
        const parentId = node.folder.parentId;
        node = parentId ? folderMap.value[parentId] : null;
    }
    return false;
}

async function refreshCurrent(): Promise<void> {
    if (!rootNode.value) {
        await loadRoot();
        return;
    }
    const current = currentFolderId.value !== null ? folderMap.value[currentFolderId.value] : null;
    if (current) {
        current.children = null;
        current.expanded = true;
        await loadChildren(current);
        current.expanded = true;
        bumpTreeVersion();
    }
    await loadFiles();
}

async function loadRoot(): Promise<void> {
    treeLoading.value = true;
    rootError.value = "";
    try {
        const root = await getPictureRootApi();
        const node: FolderNode = { folder: root, children: null, expanded: false, loading: false };
        registerFolderNode(node);
        rootNode.value = node;
        currentFolderId.value = root.id;
        await loadChildren(node);
        node.expanded = true;
        await loadFiles();
    } catch (error) {
        console.error(error);
        rootError.value = "图片库尚未配置或刷新，请先在管理面板配置图片根目录并刷新数据库。";
        rootNode.value = null;
    } finally {
        treeLoading.value = false;
    }
}

function onLightboxKeydown(e: KeyboardEvent): void {
    if (!lightboxVisible.value) return;
    if (e.key === "Escape") closeLightbox();
    else if (e.key === "ArrowLeft") lightboxShift(-1);
    else if (e.key === "ArrowRight") lightboxShift(1);
    else if (e.key === "+" || e.key === "=") lightboxZoomIn();
    else if (e.key === "-" || e.key === "_") lightboxZoomOut();
    else if (e.key === "0") lightboxZoomReset();
}

watch(searchQuery, () => {
    if (searchTimer) clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
        currentPage.value = 1;
        loadFiles();
    }, 300);
});

watch(currentPage, (page) => {
    pageInput.value = String(page);
});

watch(globalSearchQuery, () => {
    if (globalSearchTimer) clearTimeout(globalSearchTimer);
    globalSearchTimer = setTimeout(() => {
        runGlobalSearch();
    }, 350);
});

watch(lightboxVisible, (visible) => {
    setLightboxScrollLock(visible);
});

watch(illustrationSelectedStyle, () => {
    applyExistingPictureIllustration();
});

usePictureIllustrationSocket(handlePictureIllustrationWsMessage);

onMounted(async () => {
    await loadRoot();
    restorePendingPictureIllustration();
    document.addEventListener("keydown", onLightboxKeydown);
});

onUnmounted(() => {
    clearPictureIllustrationPendingTimer();
    if (searchTimer) clearTimeout(searchTimer);
    if (globalSearchTimer) clearTimeout(globalSearchTimer);
    setLightboxScrollLock(false);
    document.removeEventListener("keydown", onLightboxKeydown);
    for (const url of Object.values(thumbUrlMap.value)) URL.revokeObjectURL(url);
    for (const url of Object.values(contentUrlMap.value)) URL.revokeObjectURL(url);
    if (detailPreviewUrl.value) URL.revokeObjectURL(detailPreviewUrl.value);
    if (lightboxUrl.value) URL.revokeObjectURL(lightboxUrl.value);
});
</script>

<template>
    <div
        class="picture-page"
        :class="{ 'picture-page--dark': theme.darkMode }"
        :style="{ minHeight: `calc(96vh - ${minHeight}px)` }"
    >
        <component :is="pageScrollComponent" :class="pageScrollClass" :trigger="isMobile ? 'none' : undefined">
            <section
                class="picture-shell"
                :class="{ 'picture-shell--focus': hasFocusedFile }"
                :style="focusVeilStyle"
            >
            <header class="picture-topbar">
                <div class="picture-topbar-left">

                    <div class="picture-meta">
                        <span class="picture-breadcrumb">{{ breadcrumbText }}</span>
                        <span v-if="totalItems > 0">{{ totalItems }} 张图片</span>
                        <span v-if="hasSelection">已选 {{ selectedCount }} 张</span>
                    </div>
                </div>

                <div class="picture-topbar-right">
                    <div class="picture-global-search">
                        <button class="picture-action-btn" type="button" title="全局搜索" @click="openGlobalSearch">
                            <Icon icon="material-symbols:manage-search-rounded" :width="18" :height="18" />
                        </button>
                        <template v-if="globalSearchVisible">
                            <div class="picture-global-search-backdrop" @click="closeGlobalSearch"></div>
                            <div class="picture-global-search-panel" @click.stop>
                                <div class="picture-global-search-head">
                                    <n-input
                                        ref="globalSearchInputRef"
                                        v-model:value="globalSearchQuery"
                                        placeholder="全局语义搜索（如：海边日落）"
                                        clearable
                                        @keyup.enter="runGlobalSearch"
                                        @keyup.esc="closeGlobalSearch"
                                        @clear="clearGlobalSearch"
                                    >
                                        <template #prefix>
                                            <Icon icon="material-symbols:search-rounded" />
                                        </template>
                                    </n-input>
                                    <button class="picture-mini-btn" type="button" title="关闭" @click="closeGlobalSearch">
                                        <Icon icon="material-symbols:close-rounded" :width="16" :height="16" />
                                    </button>
                                </div>
                                <n-spin :show="globalSearchLoading">
                                    <n-scrollbar class="picture-global-search-scroll">
                                        <div v-if="globalSearchResults.length > 0" class="picture-global-search-list">
                                            <div
                                                v-for="item in globalSearchResults"
                                                :key="item.file.id"
                                                class="picture-global-search-item"
                                                :title="`相似度 ${(item.score * 100).toFixed(1)}% · ${item.file.relativePath}`"
                                                @click="openSearchResult(item)"
                                            >
                                                <div class="picture-global-search-thumb">
                                                    <img
                                                        v-if="thumbUrlMap[thumbKey(item.file.id, 256)]"
                                                        :src="thumbUrlMap[thumbKey(item.file.id, 256)]"
                                                        :alt="item.file.filename"
                                                    />
                                                    <Icon v-else icon="material-symbols:photo-rounded" :width="22" :height="22" />
                                                </div>
                                                <div class="picture-global-search-info">
                                                    <div class="picture-global-search-name">{{ item.file.filename }}</div>
                                                    <div class="picture-global-search-path">{{ folderPathFromFile(item.file) }}</div>
                                                </div>
                                                <div class="picture-global-search-score">{{ (item.score * 100).toFixed(0) }}%</div>
                                            </div>
                                        </div>
                                        <n-empty
                                            v-else-if="!globalSearchLoading && globalSearchQuery.trim()"
                                            size="small"
                                            description="未找到匹配图片"
                                        />
                                        <div v-else class="picture-global-search-hint">输入关键词以全局搜索图片</div>
                                    </n-scrollbar>
                                </n-spin>
                            </div>
                        </template>
                    </div>
                    <n-input
                        v-model:value="searchQuery"
                        placeholder="搜索当前目录图片"
                        clearable
                        class="picture-search"
                        @keyup.enter="handleSearch"
                    >
                        <template #prefix>
                            <Icon icon="material-symbols:search-rounded" />
                        </template>
                    </n-input>
                    <div class="picture-sort-group">
                        <button
                            v-for="option in SORT_OPTIONS"
                            :key="option.value"
                            type="button"
                            class="picture-sort-btn"
                            :class="{ active: sortBy === option.value }"
                            :title="`按${option.label}排序`"
                            @click="toggleSortBy(option.value)"
                        >
                            <Icon :icon="option.icon" :width="16" :height="16" />
                            <span class="picture-sort-label">{{ option.label }}</span>
                        </button>
                        <button
                            type="button"
                            class="picture-sort-order"
                            :title="sortOrder === 'asc' ? '升序' : '降序'"
                            @click="toggleSortOrder"
                        >
                            <Icon
                                :icon="sortOrder === 'asc'
                                    ? 'material-symbols:arrow-upward-rounded'
                                    : 'material-symbols:arrow-downward-rounded'"
                                :width="16"
                                :height="16"
                            />
                        </button>
                    </div>
                    <n-button size="small" quaternary @click="clearSearch">清空</n-button>
                    <button class="picture-action-btn" type="button" title="刷新当前目录" @click="refreshCurrent">
                        <Icon icon="material-symbols:refresh-rounded" :width="18" :height="18" />
                    </button>
                    <button class="picture-action-btn picture-action-btn--accent" type="button" title="新建文件夹" @click="openCreateFolderModal">
                        <Icon icon="material-symbols:create-new-folder-rounded" :width="18" :height="18" />
                    </button>
                </div>
            </header>

            <div class="picture-grid">
                <section class="picture-panel picture-tree-panel">
                    <div class="picture-section-head">
                        <div>
                            <div class="picture-section-title">目录</div>
                            <div class="picture-section-subtitle">点击展开与浏览</div>
                        </div>
                        <button class="picture-action-btn" type="button" title="新建文件夹" @click="openCreateFolderModal">
                            <Icon icon="material-symbols:add-rounded" :width="18" :height="18" />
                        </button>
                    </div>

                    <n-spin :show="treeLoading">
                        <n-scrollbar v-if="visibleTreeNodes.length > 0" class="picture-tree-scroll">
                            <div class="picture-tree-list">
                                <div
                                    v-for="item in visibleTreeNodes"
                                    :key="item.node.folder.id"
                                    class="picture-tree-item"
                                    :class="{
                                        active: currentFolderId === item.node.folder.id,
                                        root: !!item.node.folder.isRoot
                                    }"
                                    :style="{ paddingLeft: `${10 + item.depth * 16}px` }"
                                    @click="selectFolder(item.node)"
                                >
                                    <button
                                        class="picture-tree-caret"
                                        type="button"
                                        :class="{ expanded: item.node.expanded }"
                                        :title="item.node.expanded ? '折叠' : '展开'"
                                        @click.stop="toggleExpand(item.node)"
                                    >
                                        <Icon
                                            v-if="item.node.children === null && !item.node.expanded"
                                            icon="material-symbols:chevron-right-rounded"
                                            :width="16"
                                            :height="16"
                                        />
                                        <Icon
                                            v-else-if="item.node.expanded"
                                            icon="material-symbols:expand-more-rounded"
                                            :width="16"
                                            :height="16"
                                        />
                                        <Icon v-else icon="material-symbols:chevron-right-rounded" :width="16" :height="16" />
                                    </button>
                                    <Icon
                                        class="picture-tree-icon"
                                        :icon="item.node.folder.isRoot
                                            ? 'material-symbols:photo-library-outline-rounded'
                                            : (item.node.expanded
                                                ? 'material-symbols:folder-open-rounded'
                                                : 'material-symbols:folder-rounded')"
                                        :width="18"
                                        :height="18"
                                    />
                                    <div class="picture-tree-name">{{ item.node.folder.name }}</div>
                                    <div class="picture-tree-actions" v-if="!item.node.folder.isRoot">
                                        <button class="picture-mini-btn" type="button" title="重命名" @click.stop="openRenameFolderModal(item.node, $event)">
                                            <Icon icon="material-symbols:edit-outline-rounded" :width="14" :height="14" />
                                        </button>
                                        <button class="picture-mini-btn" type="button" title="移动" @click.stop="openMoveFolderModal(item.node, $event)">
                                            <Icon icon="material-symbols:drive-file-move-outline-rounded" :width="14" :height="14" />
                                        </button>
                                        <button class="picture-mini-btn picture-mini-btn--danger" type="button" title="删除" @click.stop="openDeleteFolderModal(item.node, $event)">
                                            <Icon icon="material-symbols:delete-outline-rounded" :width="14" :height="14" />
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </n-scrollbar>
                        <n-empty v-else-if="!treeLoading" size="small" :description="rootError || '暂无目录'" />
                    </n-spin>
                </section>

                <section class="picture-panel picture-gallery-panel">
                    <div class="picture-section-head">
                        <div class="min-w-0">
                            <div class="picture-section-title">{{ currentFolder?.name || '图片画廊' }}</div>
                            <div class="picture-section-subtitle">
                                {{ hasSelection ? `已选 ${selectedCount} 张，可批量移动或删除` : '悬浮图片可查看大图与选择' }}
                            </div>
                        </div>
                        <div class="picture-gallery-tools">
                            <button
                                v-if="files.length > 0"
                                class="picture-chip-btn"
                                type="button"
                                @click="toggleSelectAllPage"
                            >
                                <Icon :icon="allPageSelected ? 'material-symbols:deselect-rounded' : 'material-symbols:select-all-rounded'" :width="14" :height="14" />
                                {{ allPageSelected ? '取消本页' : '全选本页' }}
                            </button>
                            <button
                                v-if="hasSelection"
                                class="picture-chip-btn"
                                type="button"
                                @click="clearSelection"
                            >
                                <Icon icon="material-symbols:close-rounded" :width="14" :height="14" />
                                清除选择
                            </button>
                            <button
                                v-if="hasSelection"
                                class="picture-chip-btn picture-chip-btn--accent"
                                type="button"
                                @click="openMoveFilesModal"
                            >
                                <Icon icon="material-symbols:drive-file-move-outline-rounded" :width="14" :height="14" />
                                移动
                            </button>
                            <button
                                v-if="hasSelection"
                                class="picture-chip-btn picture-chip-btn--danger"
                                type="button"
                                @click="openDeleteFilesModal"
                            >
                                <Icon icon="material-symbols:delete-outline-rounded" :width="14" :height="14" />
                                删除
                            </button>
                        </div>
                    </div>

                    <n-spin :show="filesLoading">
                        <n-scrollbar v-if="files.length > 0" class="picture-gallery-scroll">
                        <div class="picture-gallery">
                            <div
                                v-for="(file, idx) in files"
                                :key="file.id"
                                class="picture-card"
                                :class="{ selected: !!selectedFileIds[file.id], focused: focusedFileId === file.id }"
                                @click="focusFile(file)"
                            >
                                <div class="picture-card-image">
                                    <img
                                        v-if="thumbUrlMap[thumbKey(file.id, 256)]"
                                        :src="thumbUrlMap[thumbKey(file.id, 256)]"
                                        :alt="file.filename"
                                        loading="lazy"
                                    />
                                    <div v-else-if="thumbErrorMap[thumbKey(file.id, 256)]" class="picture-card-placeholder">
                                        <Icon icon="material-symbols:broken-image-rounded" :width="28" :height="28" />
                                    </div>
                                    <div v-else class="picture-card-placeholder picture-card-placeholder--loading">
                                        <Icon icon="material-symbols:photo-rounded" :width="28" :height="28" />
                                    </div>

                                    <button
                                        class="picture-card-check"
                                        type="button"
                                        :class="{ checked: !!selectedFileIds[file.id] }"
                                        :title="selectedFileIds[file.id] ? '取消选择' : '选择'"
                                        @click="toggleFileSelection(file, $event)"
                                    >
                                        <Icon
                                            :icon="selectedFileIds[file.id]
                                                ? 'material-symbols:check-circle-rounded'
                                                : 'material-symbols:radio-button-unchecked-rounded'"
                                            :width="20"
                                            :height="20"
                                        />
                                    </button>

                                    <button
                                        class="picture-card-zoom"
                                        type="button"
                                        title="查看大图"
                                        @click.stop="openLightbox(file, idx)"
                                    >
                                        <Icon icon="material-symbols:zoom-in-rounded" :width="22" :height="22" />
                                    </button>

                                    <div class="picture-card-overlay">
                                        <div class="picture-card-name">{{ file.filename }}</div>
                                        <div class="picture-card-sub">
                                            <span v-if="file.width && file.height">{{ file.width }}×{{ file.height }}</span>
                                            <span v-if="file.ext">· {{ file.ext.toUpperCase() }}</span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                        </n-scrollbar>

                        <n-empty v-else-if="!filesLoading" description="当前目录暂无图片">
                            <template #extra>
                                <n-button size="small" @click="refreshCurrent">重新加载</n-button>
                            </template>
                        </n-empty>
                    </n-spin>

                    <div v-if="totalItems > 0" class="picture-pagination">
                        <button
                            class="picture-pager-btn"
                            type="button"
                            :disabled="!canPrevPage"
                            @click="handlePageChange(currentPage - 1)"
                        >
                            <Icon icon="material-symbols:chevron-left-rounded" :width="18" :height="18" />
                        </button>
                        <span class="picture-pager-info">
                            <input
                                v-model="pageInput"
                                class="picture-pager-input"
                                type="number"
                                min="1"
                                :max="totalPages"
                                @keyup.enter="handlePageInputSubmit"
                                @blur="handlePageInputSubmit"
                            />
                            <span class="picture-pager-total">/ {{ totalPages }}</span>
                        </span>
                        <button
                            class="picture-pager-btn"
                            type="button"
                            :disabled="!canNextPage"
                            @click="handlePageChange(currentPage + 1)"
                        >
                            <Icon icon="material-symbols:chevron-right-rounded" :width="18" :height="18" />
                        </button>
                    </div>
                </section>

                <aside class="picture-panel picture-detail-panel">
                    <div class="picture-section-head">
                        <div class="min-w-0">
                            <div class="picture-section-title">详情</div>
                            <div class="picture-section-subtitle">{{ focusedFile?.filename || '未选择图片' }}</div>
                        </div>
                        <button
                            v-if="hasFocusedFile"
                            class="picture-action-btn"
                            type="button"
                            title="查看大图"
                            @click="focusedFile && openLightbox(focusedFile, Math.max(0, files.findIndex(f => f.id === focusedFile!.id)))"
                        >
                            <Icon icon="material-symbols:fullscreen-rounded" :width="16" :height="16" />
                        </button>
                    </div>

                    <n-scrollbar class="picture-detail-scroll">
                        <n-spin :show="detailLoading" size="small">
                            <template v-if="hasFocusedFile">
                                <div class="picture-detail-preview">
                                    <img
                                        v-if="detailPreviewUrl"
                                        :src="detailPreviewUrl"
                                        :alt="focusedFile?.filename"
                                        @click="focusedFile && openLightbox(focusedFile, Math.max(0, files.findIndex(f => f.id === focusedFile!.id)))"
                                    />
                                    <div v-else class="picture-detail-placeholder">
                                        <Icon icon="material-symbols:photo-rounded" :width="40" :height="40" />
                                    </div>
                                </div>

                                <div class="picture-detail-actions">
                                    <button class="picture-chip-btn" type="button" @click="focusedFile && openFileRenameModal(focusedFile)">
                                        <Icon icon="material-symbols:edit-outline-rounded" :width="14" :height="14" />
                                        重命名
                                    </button>
                                    <button class="picture-chip-btn" type="button" @click="focusedFile && openPictureIllustrationModal(focusedFile)">
                                        <Icon icon="material-symbols:auto-awesome-rounded" :width="14" :height="14" />
                                        生图
                                    </button>
                                    <button class="picture-chip-btn" type="button" @click="downloadFocusedFile">
                                        <Icon icon="material-symbols:download-rounded" :width="14" :height="14" />
                                        下载
                                    </button>
                                    <button
                                        class="picture-chip-btn picture-chip-btn--danger"
                                        type="button"
                                        @click="() => { if (focusedFile) { selectedFileIds = { ...selectedFileIds, [focusedFile.id]: true }; openDeleteFilesModal(); } }"
                                    >
                                        <Icon icon="material-symbols:delete-outline-rounded" :width="14" :height="14" />
                                        删除
                                    </button>
                                </div>

                                <div class="picture-info-block">
                                    <div class="picture-info-row">
                                        <span class="picture-info-key">文件名</span>
                                        <span class="picture-info-val" :title="focusedFile?.filename">{{ focusedFile?.filename }}</span>
                                    </div>
                                    <div class="picture-info-row">
                                        <span class="picture-info-key">尺寸</span>
                                        <span class="picture-info-val">
                                            {{ focusedFile?.width && focusedFile?.height
                                                ? `${focusedFile.width} × ${focusedFile.height}`
                                                : '--' }}
                                        </span>
                                    </div>
                                    <div class="picture-info-row">
                                        <span class="picture-info-key">大小</span>
                                        <span class="picture-info-val">{{ formatFileSize(focusedFile?.fileSize) }}</span>
                                    </div>
                                    <div class="picture-info-row">
                                        <span class="picture-info-key">类型</span>
                                        <span class="picture-info-val">{{ focusedFile?.ext ? focusedFile.ext.toUpperCase() : '--' }}</span>
                                    </div>
                                    <div class="picture-info-row">
                                        <span class="picture-info-key">修改时间</span>
                                        <span class="picture-info-val">{{ formatDate(focusedFile?.lastModifiedTime) }}</span>
                                    </div>
                                    <div class="picture-info-row">
                                        <span class="picture-info-key">入库时间</span>
                                        <span class="picture-info-val">{{ formatDate(focusedFile?.createTime) }}</span>
                                    </div>
                                </div>

                                <div class="picture-info-title">
                                    <Icon icon="material-symbols:camera-rounded" :width="16" :height="16" />
                                    拍摄信息
                                </div>
                                <div class="picture-info-block">
                                    <div class="picture-info-row">
                                        <span class="picture-info-key">拍摄时间</span>
                                        <span class="picture-info-val">{{ formatDate(focusedDetail?.metadata?.takenTime || focusedFile?.takenTime) }}</span>
                                    </div>
                                    <div class="picture-info-row">
                                        <span class="picture-info-key">相机</span>
                                        <span class="picture-info-val">
                                            {{ [focusedDetail?.metadata?.cameraMake, focusedDetail?.metadata?.cameraModel].filter(Boolean).join(' ') || '--' }}
                                        </span>
                                    </div>
                                    <div class="picture-info-row">
                                        <span class="picture-info-key">镜头</span>
                                        <span class="picture-info-val">{{ focusedDetail?.metadata?.lensModel || '--' }}</span>
                                    </div>
                                    <div class="picture-info-row">
                                        <span class="picture-info-key">光圈</span>
                                        <span class="picture-info-val">{{ focusedDetail?.metadata?.aperture || '--' }}</span>
                                    </div>
                                    <div class="picture-info-row">
                                        <span class="picture-info-key">快门</span>
                                        <span class="picture-info-val">{{ focusedDetail?.metadata?.shutterSpeed || '--' }}</span>
                                    </div>
                                    <div class="picture-info-row">
                                        <span class="picture-info-key">ISO</span>
                                        <span class="picture-info-val">{{ focusedDetail?.metadata?.iso ?? '--' }}</span>
                                    </div>
                                    <div class="picture-info-row">
                                        <span class="picture-info-key">焦距</span>
                                        <span class="picture-info-val">{{ focusedDetail?.metadata?.focalLength || '--' }}</span>
                                    </div>
                                </div>

                                <div class="picture-info-title">
                                    <Icon icon="material-symbols:location-on-rounded" :width="16" :height="16" />
                                    位置信息
                                </div>
                                <div class="picture-info-block">
                                    <div class="picture-info-row">
                                        <span class="picture-info-key">经纬度</span>
                                        <span class="picture-info-val">{{ gpsText(focusedDetail?.metadata) }}</span>
                                    </div>
                                    <div class="picture-info-row">
                                        <span class="picture-info-key">海拔</span>
                                        <span class="picture-info-val">
                                            {{ focusedDetail?.metadata?.gpsAltitude !== null && focusedDetail?.metadata?.gpsAltitude !== undefined
                                                ? `${Number(focusedDetail.metadata.gpsAltitude).toFixed(2)} m`
                                                : '--' }}
                                        </span>
                                    </div>
                                    <div class="picture-info-row" v-if="gpsMapUrl(focusedDetail?.metadata)">
                                        <span class="picture-info-key">地图</span>
                                        <a
                                            class="picture-info-link"
                                            :href="gpsMapUrl(focusedDetail?.metadata)"
                                            target="_blank"
                                            rel="noopener noreferrer"
                                        >
                                            在地图中查看
                                            <Icon icon="material-symbols:open-in-new-rounded" :width="12" :height="12" />
                                        </a>
                                    </div>
                                </div>
                            </template>

                            <n-empty v-else size="small" description="选择一张图片以查看详情与拍摄信息" />
                        </n-spin>
                    </n-scrollbar>
                </aside>
            </div>
            </section>
        </component>

        <n-modal v-model:show="folderModalVisible" :mask-closable="false" class="picture-modal-wrap">
            <n-card
                :title="folderModalMode === 'create' ? '新建文件夹' : '重命名文件夹'"
                class="picture-modal"
                closable
                @close="folderModalVisible = false"
            >
                <div class="picture-modal-form">
                    <div class="picture-modal-field">
                        <div class="picture-modal-label">文件夹名称</div>
                        <n-input
                            v-model:value="folderFormName"
                            maxlength="120"
                            show-count
                            placeholder="请输入文件夹名称"
                            @keyup.enter="submitFolderModal"
                        />
                    </div>
                </div>
                <div class="picture-modal-actions">
                    <n-button :disabled="folderSubmitting" @click="folderModalVisible = false">取消</n-button>
                    <n-button type="primary" :loading="folderSubmitting" @click="submitFolderModal">保存</n-button>
                </div>
            </n-card>
        </n-modal>

        <n-modal v-model:show="moveModalVisible" :mask-closable="false" class="picture-modal-wrap">
            <n-card
                :title="moveModalMode === 'folder' ? '移动文件夹' : '移动图片'"
                class="picture-modal picture-modal--tree"
                closable
                @close="moveModalVisible = false"
            >
                <div class="picture-modal-subtitle">选择目标文件夹</div>
                <n-scrollbar class="picture-modal-tree-scroll">
                    <div class="picture-modal-tree">
                        <div
                            v-for="item in moveTargetCandidates"
                            :key="item.node.folder.id"
                            class="picture-modal-tree-item"
                            :class="{ active: moveModalTargetId === item.node.folder.id }"
                            :style="{ paddingLeft: `${10 + item.depth * 16}px` }"
                            @click="pickMoveTarget(item.node)"
                        >
                            <Icon
                                class="picture-tree-icon"
                                :icon="item.node.folder.isRoot
                                    ? 'material-symbols:photo-library-outline-rounded'
                                    : 'material-symbols:folder-rounded'"
                                :width="16"
                                :height="16"
                            />
                            <span class="picture-tree-name">{{ item.node.folder.name }}</span>
                            <Icon
                                v-if="moveModalTargetId === item.node.folder.id"
                                icon="material-symbols:check-circle-rounded"
                                :width="16"
                                :height="16"
                                class="picture-modal-tree-check"
                            />
                        </div>
                    </div>
                </n-scrollbar>
                <div class="picture-modal-actions">
                    <n-button :disabled="moveSubmitting" @click="moveModalVisible = false">取消</n-button>
                    <n-button type="primary" :loading="moveSubmitting" @click="submitMoveModal">移动到此处</n-button>
                </div>
            </n-card>
        </n-modal>

        <n-modal v-model:show="fileRenameModalVisible" :mask-closable="false" class="picture-modal-wrap">
            <n-card title="重命名图片" class="picture-modal" closable @close="fileRenameModalVisible = false">
                <div class="picture-modal-form">
                    <div class="picture-modal-field">
                        <div class="picture-modal-label">文件名<span v-if="fileRenameOriginalExt" class="picture-modal-hint">（扩展名 {{ fileRenameOriginalExt }} 不可更改）</span></div>
                        <n-input
                            v-model:value="fileRenameName"
                            maxlength="200"
                            show-count
                            placeholder="请输入文件名"
                            @keyup.enter="submitFileRenameModal"
                        />
                    </div>
                </div>
                <div class="picture-modal-actions">
                    <n-button :disabled="fileRenameSubmitting" @click="fileRenameModalVisible = false">取消</n-button>
                    <n-button type="primary" :loading="fileRenameSubmitting" @click="submitFileRenameModal">保存</n-button>
                </div>
            </n-card>
        </n-modal>

        <n-modal
            v-model:show="illustrationModalVisible"
            :mask-closable="false"
            :close-on-esc="!illustrationLoading"
            class="picture-modal-wrap"
        >
            <n-card
                title="AI 生图"
                class="picture-modal picture-modal--illustration"
                :closable="!illustrationLoading"
                @close="closePictureIllustrationModal"
            >
                <div class="picture-modal-form">
                    <div class="picture-modal-field">
                        <div class="picture-modal-label">图片</div>
                        <div class="picture-illustration-file" :title="illustrationFileName">{{ illustrationFileName || '--' }}</div>
                    </div>
                    <div class="picture-modal-field">
                        <div class="picture-modal-label">风格</div>
                        <n-spin :show="illustrationStylesLoading || pictureIllustrationsLoading" size="small">
                            <n-radio-group v-model:value="illustrationSelectedStyle" :disabled="illustrationLoading" name="picture-illustration-style">
                                <n-space :size="14" wrap class="picture-illustration-style-group">
                                    <n-radio v-for="style in illustrationStyles" :key="style.name" :value="style.name">
                                        {{ style.displayName }}
                                    </n-radio>
                                </n-space>
                            </n-radio-group>
                        </n-spin>
                    </div>
                    <div v-if="illustrationStatus" class="picture-illustration-status" :class="`picture-illustration-status--${illustrationStatus.toLowerCase()}`">
                        <Icon
                            :icon="illustrationStatus === 'SUCCESS'
                                ? 'material-symbols:check-circle-rounded'
                                : illustrationStatus === 'FAILED'
                                    ? 'material-symbols:error-rounded'
                                    : 'material-symbols:hourglass-top-rounded'"
                            :width="16"
                            :height="16"
                        />
                        <span>
                            {{ illustrationStatus === 'SUCCESS'
                                ? '生成完成'
                                : illustrationStatus === 'FAILED'
                                    ? '生成失败，请稍后重试'
                                    : '正在生成，完成后会自动展示结果' }}
                        </span>
                    </div>
                    <div v-if="illustrationResultUrl" class="picture-illustration-result">
                        <img :src="illustrationResultUrl" alt="AI 生图结果" />
                    </div>
                </div>
                <div class="picture-modal-actions">
                    <n-button :disabled="illustrationLoading" @click="closePictureIllustrationModal">关闭</n-button>
                    <n-button
                        type="primary"
                        :loading="illustrationLoading"
                        :disabled="illustrationLoading || illustrationStylesLoading || pictureIllustrationsLoading || !illustrationSelectedStyle || hasExistingSelectedIllustration"
                        @click="submitPictureIllustration"
                    >
                        生成
                    </n-button>
                </div>
            </n-card>
        </n-modal>

        <n-modal v-model:show="deleteModalVisible" :mask-closable="false" class="picture-modal-wrap">
            <n-card
                :title="deleteMode === 'folder' ? '删除文件夹' : '删除图片'"
                class="picture-modal"
                closable
                @close="deleteModalVisible = false"
            >
                <div class="picture-modal-form">
                    <template v-if="deleteMode === 'folder'">
                        <div>确定删除文件夹「<span class="picture-danger-text">{{ deleteFolderName }}</span>」？</div>
                        <div class="picture-modal-warn">默认仅可删除空文件夹；勾选下方选项将递归物理删除该目录及所有内容，不可恢复。</div>
                        <n-checkbox v-model:checked="deleteFolderRecursive">
                            递归删除全部子目录与图片
                        </n-checkbox>
                    </template>
                    <template v-else>
                        <div>确定删除选中的 <span class="picture-danger-text">{{ deleteFileIds.length }}</span> 张图片？</div>
                        <div class="picture-modal-warn">此操作为物理删除，不可恢复。</div>
                    </template>
                </div>
                <div class="picture-modal-actions">
                    <n-button :disabled="deleteSubmitting" @click="deleteModalVisible = false">取消</n-button>
                    <n-button type="error" :loading="deleteSubmitting" @click="submitDeleteModal">确认删除</n-button>
                </div>
            </n-card>
        </n-modal>

        <Teleport to="body">
            <Transition name="picture-lightbox">
                <div v-if="lightboxVisible" class="picture-lightbox">
                    <div class="picture-lightbox-bg">
                        <img v-if="lightboxUrl" :src="lightboxUrl" alt="" />
                    </div>
                    <div class="picture-lightbox-overlay" />

                    <button class="picture-lightbox-close" type="button" title="关闭 (Esc)" @click="closeLightbox">
                        <Icon icon="material-symbols:close-rounded" :width="24" :height="24" />
                    </button>

                    <button
                        class="picture-lightbox-nav picture-lightbox-nav--prev"
                        type="button"
                        title="上一张 (←)"
                        :disabled="files.length < 2"
                        @click="lightboxShift(-1)"
                    >
                        <Icon icon="material-symbols:chevron-left-rounded" :width="32" :height="32" />
                    </button>
                    <button
                        class="picture-lightbox-nav picture-lightbox-nav--next"
                        type="button"
                        title="下一张 (→)"
                        :disabled="files.length < 2"
                        @click="lightboxShift(1)"
                    >
                        <Icon icon="material-symbols:chevron-right-rounded" :width="32" :height="32" />
                    </button>

                    <div class="picture-lightbox-stage">
                        <n-spin :show="lightboxLoading" size="large">
                            <img
                                v-if="lightboxUrl"
                                class="picture-lightbox-image"
                                :src="lightboxUrl"
                                :alt="lightboxFile?.filename"
                                :style="lightboxImageStyle"
                                draggable="false"
                                @pointerdown="onLightboxPointerDown"
                                @pointermove="onLightboxPointerMove"
                                @pointerup="onLightboxPointerUp"
                                @pointercancel="onLightboxPointerUp"
                            />
                            <div v-else class="picture-lightbox-empty">
                                <Icon icon="material-symbols:photo-rounded" :width="48" :height="48" />
                            </div>
                        </n-spin>
                    </div>

                    <div class="picture-lightbox-controls">
                        <button
                            class="picture-lightbox-ctrl"
                            type="button"
                            title="缩小 (-)"
                            :disabled="!lightboxCanZoomOut"
                            @click="lightboxZoomOut"
                        >
                            <Icon icon="material-symbols:remove-rounded" :width="20" :height="20" />
                        </button>
                        <span class="picture-lightbox-zoom-value">{{ lightboxZoomText }}</span>
                        <button
                            class="picture-lightbox-ctrl"
                            type="button"
                            title="放大 (+)"
                            :disabled="!lightboxCanZoomIn"
                            @click="lightboxZoomIn"
                        >
                            <Icon icon="material-symbols:add-rounded" :width="20" :height="20" />
                        </button>
                        <button
                            class="picture-lightbox-ctrl"
                            type="button"
                            title="复位 (0)"
                            :disabled="!lightboxCanReset"
                            @click="lightboxZoomReset"
                        >
                            <Icon icon="material-symbols:restart-alt-rounded" :width="20" :height="20" />
                        </button>
                    </div>

                    <div class="picture-lightbox-caption">
                        <div class="picture-lightbox-name">{{ lightboxFile?.filename }}</div>
                        <div class="picture-lightbox-sub">
                            <span v-if="lightboxFile?.width && lightboxFile?.height">{{ lightboxFile.width }}×{{ lightboxFile.height }}</span>
                            <span v-if="focusedDetail?.metadata?.cameraModel"> · {{ focusedDetail.metadata.cameraModel }}</span>
                            <span v-if="focusedDetail?.metadata?.focalLength"> · {{ focusedDetail.metadata.focalLength }}</span>
                            <span v-if="focusedDetail?.metadata?.aperture"> · ƒ{{ focusedDetail.metadata.aperture }}</span>
                            <span v-if="focusedDetail?.metadata?.iso"> · ISO{{ focusedDetail.metadata.iso }}</span>
                            <span class="picture-lightbox-pos">{{ lightboxIndex + 1 }} / {{ files.length }}</span>
                        </div>
                    </div>
                </div>
            </Transition>
        </Teleport>
    </div>
</template>

<style scoped>
.picture-page {
    position: relative;
    isolation: isolate;
    display: flex;
    flex-direction: column;
    height: 100%;
    overflow: hidden;
    margin: 0;
    box-sizing: border-box;
    color: var(--mc-text);
}

.picture-page-static {
    display: contents;
}

.picture-page-scroll {
    width: 100%;
    height: 100%;
    min-height: 0;
}

.picture-page-scroll :deep(.n-scrollbar-container),
.picture-page-scroll :deep(.n-scrollbar-content) {
    min-height: 100%;
}

.picture-shell {
    position: relative;
    z-index: 2;
    display: flex;
    flex-direction: column;
    gap: 12px;
    flex: 1 1 auto;
    min-height: 0;
    box-sizing: border-box;
    overflow: hidden;
    padding: 14px;
    background:
        var(--mc-shell-bg);
    backdrop-filter: blur(9px);
}

.picture-shell::before {
    position: absolute;
    inset: 0;
    z-index: 0;
    content: "";
    pointer-events: none;
    background:
        radial-gradient(circle at 18% 22%, var(--mc-card-bg), transparent 45%),
        linear-gradient(180deg, rgba(6, 10, 20, 0.1), rgba(6, 10, 20, 0.22));
}

.picture-shell > * {
    position: relative;
    z-index: 1;
}

.picture-shell::after {
    position: absolute;
    inset: -120px;
    z-index: 0;
    content: "";
    pointer-events: none;
    background: var(--focus-veil);
    background-size: cover;
    background-position: center;
    opacity: 0;
    filter: blur(56px) saturate(1.4);
    transition: opacity 0.6s ease;
}

.picture-shell--focus::after {
    opacity: 0.7;
}

.picture-page--dark .picture-shell::after {
    filter: blur(58px) saturate(1.2) brightness(0.78);
}

.picture-topbar {
    position: relative;
    z-index: 20;
    display: flex;
    flex-wrap: wrap;
    flex: 0 0 auto;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 16px;
    border: 1px solid var(--mc-border);
    border-radius: 12px;
    background: var(--mc-panel-bg);
    backdrop-filter: blur(9px);
    box-shadow: var(--mc-highlight);
}

.picture-topbar-left,
.picture-topbar-right {
    display: flex;
    align-items: center;
    gap: 12px;
}

.picture-topbar-left {
    flex: 1 1 260px;
    min-width: 0;
}

.picture-topbar-right {
    flex: 1 1 520px;
    min-width: 0;
    justify-content: flex-end;
    flex-wrap: wrap;
}

.picture-search {
    width: min(320px, 100%);
    flex: 1 1 200px;
}

.picture-global-search {
    position: relative;
    flex-shrink: 0;
}

.picture-global-search-backdrop {
    position: fixed;
    inset: 0;
    z-index: 40;
    background: transparent;
}

.picture-global-search-panel {
    position: absolute;
    top: calc(100% + 8px);
    right: 0;
    z-index: 41;
    width: min(440px, 92vw);
    max-height: min(72vh, 560px);
    display: flex;
    flex-direction: column;
    border: 1px solid var(--mc-border-strong);
    border-radius: 14px;
    background: var(--mc-panel-bg-solid);
    box-shadow: var(--mc-highlight), 0 24px 80px rgba(0, 0, 0, 0.45);
    overflow: hidden;
    animation: picture-global-search-in 0.18s ease;
}

@keyframes picture-global-search-in {
    from { opacity: 0; transform: translateY(-6px); }
    to { opacity: 1; transform: translateY(0); }
}

.picture-global-search-head {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 12px;
    border-bottom: 1px solid var(--mc-border);
    flex: 0 0 auto;
}

.picture-global-search-head .n-input {
    flex: 1 1 auto;
}

.picture-global-search-panel > :deep(.n-spin-container),
.picture-global-search-panel > :deep(.n-spin-container > .n-spin-content) {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-height: 0;
}

.picture-global-search-scroll {
    flex: 1 1 auto;
    min-height: 160px;
    max-height: calc(min(72vh, 560px) - 64px);
}

.picture-global-search-list {
    display: grid;
    gap: 2px;
    padding: 6px;
}

.picture-global-search-item {
    display: grid;
    grid-template-columns: 44px minmax(0, 1fr) auto;
    align-items: center;
    gap: 10px;
    padding: 8px;
    border-radius: 10px;
    border: 1px solid transparent;
    background: transparent;
    color: var(--mc-text);
    cursor: pointer;
    transition: background 0.2s ease, border-color 0.2s ease, transform 0.2s ease;
}

.picture-global-search-item:hover {
    background: var(--mc-card-bg-hover);
    border-color: var(--mc-border-active);
    transform: translateX(2px);
}

.picture-global-search-item:active {
    transform: translateX(2px) scale(0.992);
}

.picture-global-search-thumb {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    border-radius: 8px;
    overflow: hidden;
    background: var(--mc-card-bg);
    color: var(--mc-text-muted);
    flex-shrink: 0;
}

.picture-global-search-thumb img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
}

.picture-global-search-info {
    min-width: 0;
}

.picture-global-search-name {
    color: var(--mc-text);
    font-size: 13px;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.picture-global-search-path {
    margin-top: 2px;
    color: var(--mc-text-muted);
    font-size: 11px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.picture-global-search-score {
    flex-shrink: 0;
    padding: 2px 8px;
    border: 1px solid var(--mc-border-active);
    border-radius: 999px;
    background: var(--mc-accent-soft);
    color: var(--mc-accent);
    font-size: 11px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
}

.picture-global-search-hint {
    padding: 28px 16px;
    text-align: center;
    color: var(--mc-text-muted);
    font-size: 12px;
}

.picture-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    color: var(--mc-text-secondary);
    font-size: 12px;
}

.picture-breadcrumb {
    color: var(--mc-text);
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 340px;
}

.picture-sort-group {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 3px;
    border: 1px solid var(--mc-border);
    border-radius: 999px;
    background: var(--mc-card-bg);
}

.picture-sort-btn,
.picture-sort-order {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    height: 26px;
    padding: 0 10px;
    border: none;
    border-radius: 999px;
    background: transparent;
    color: var(--mc-text-secondary);
    cursor: pointer;
    font-size: 12px;
    transition: background 0.2s ease, color 0.2s ease, transform 0.2s ease;
}

.picture-sort-btn:hover,
.picture-sort-order:hover {
    color: var(--mc-text);
    background: var(--mc-accent-soft);
}

.picture-sort-btn.active {
    background: rgba(56, 189, 248, 0.22);
    color: var(--mc-text);
}

.picture-sort-label {
    font-weight: 600;
}

.picture-sort-order {
    width: 26px;
    padding: 0;
}

.picture-grid {
    display: grid;
    grid-template-columns: 240px minmax(0, 1fr) 340px;
    grid-template-rows: minmax(0, 1fr);
    gap: 12px;
    flex: 1 1 auto;
    min-height: 0;
}

.picture-panel {
    display: flex;
    flex-direction: column;
    min-height: 0;
    overflow: hidden;
    border: 1px solid var(--mc-border);
    border-radius: 12px;
    padding: 12px;
    background: var(--mc-panel-bg);
    backdrop-filter: blur(9px);
    box-shadow: var(--mc-highlight);
}

.picture-gallery-scroll {
    flex: 1 1 auto;
    min-height: 0;
}

.picture-section-head {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 12px;
}

.picture-section-title {
    color: var(--mc-text);
    font-size: 15px;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.picture-section-subtitle {
    margin-top: 2px;
    color: var(--mc-text-secondary);
    font-size: 12px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.picture-tree-scroll {
    flex: 1 1 auto;
    min-height: 0;
}

.picture-tree-list {
    display: grid;
    gap: 4px;
    padding: 2px;
}

.picture-tree-item {
    position: relative;
    display: grid;
    grid-template-columns: 18px 18px minmax(0, 1fr) auto;
    align-items: center;
    gap: 6px;
    padding: 7px 8px;
    border-radius: 8px;
    border: 1px solid transparent;
    background: transparent;
    color: var(--mc-text);
    cursor: pointer;
    transition: background 0.2s ease, transform 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
}

.picture-tree-item:hover {
    background: var(--mc-card-bg-hover);
    border-color: var(--mc-border-active);
    transform: scale(1.01);
    box-shadow: var(--mc-shadow);
    z-index: 10;
}

.picture-tree-item.active {
    background: var(--mc-accent-soft);
    border-color: var(--mc-border-active);
}

.picture-tree-item:active {
    transform: scale(0.992);
}

.picture-tree-caret {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 18px;
    height: 18px;
    border: none;
    border-radius: 4px;
    background: transparent;
    color: var(--mc-text-secondary);
    cursor: pointer;
    transition: transform 0.2s ease, color 0.2s ease;
}

.picture-tree-caret:hover {
    color: var(--mc-text);
}

.picture-tree-caret.expanded {
    transform: rotate(0deg);
}

.picture-tree-icon {
    color: var(--mc-text-secondary);
    flex-shrink: 0;
}

.picture-tree-item.active .picture-tree-icon {
    color: var(--mc-accent);
}

.picture-tree-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 13px;
}

.picture-tree-actions {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    opacity: 0;
    transition: opacity 0.2s ease;
}

.picture-tree-item:hover .picture-tree-actions,
.picture-tree-item.active .picture-tree-actions {
    opacity: 1;
}

.picture-mini-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    border: 1px solid var(--mc-border);
    border-radius: 999px;
    background: var(--mc-card-bg);
    color: var(--mc-text);
    cursor: pointer;
    transition: background 0.2s ease, color 0.2s ease, border-color 0.2s ease, transform 0.2s ease;
}

.picture-mini-btn:hover {
    background: var(--mc-accent-soft);
    border-color: var(--mc-border-active);
    color: var(--mc-text);
    transform: scale(1.06);
}

.picture-mini-btn--danger:hover {
    background: rgba(244, 63, 94, 0.18);
    border-color: rgba(244, 63, 94, 0.5);
}

.picture-action-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    border: 1px solid var(--mc-border);
    border-radius: 999px;
    background: var(--mc-card-bg);
    color: var(--mc-text);
    cursor: pointer;
    transition: background 0.2s ease, transform 0.2s ease, border-color 0.2s ease, color 0.2s ease;
}

.picture-action-btn:hover:not(:disabled) {
    background: var(--mc-accent-soft);
    border-color: var(--mc-border-active);
    color: var(--mc-text);
    transform: scale(1.05);
}

.picture-action-btn:active:not(:disabled) {
    transform: scale(0.96);
}

.picture-action-btn--accent {
    background: var(--mc-accent-soft);
    border-color: var(--mc-border-active);
    color: var(--mc-text);
}

.picture-gallery-tools {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
}

.picture-chip-btn {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 28px;
    padding: 0 12px;
    border: 1px solid var(--mc-border);
    border-radius: 999px;
    background: var(--mc-card-bg);
    color: var(--mc-text);
    cursor: pointer;
    font-size: 12px;
    font-weight: 600;
    transition: background 0.2s ease, transform 0.2s ease, border-color 0.2s ease, color 0.2s ease;
}

.picture-chip-btn:hover {
    background: var(--mc-card-bg-hover);
    border-color: var(--mc-border-active);
    color: var(--mc-text);
    transform: scale(1.03);
}

.picture-chip-btn:active {
    transform: scale(0.97);
}

.picture-chip-btn--accent {
    background: var(--mc-accent-soft);
    border-color: var(--mc-border-active);
    color: var(--mc-text);
}

.picture-chip-btn--danger {
    background: rgba(244, 63, 94, 0.14);
    border-color: rgba(244, 63, 94, 0.45);
    color: #e11d48;
}

.picture-chip-btn--danger:hover {
    background: rgba(244, 63, 94, 0.22);
    border-color: rgba(244, 63, 94, 0.6);
    color: var(--mc-text);
}

.picture-gallery {
    column-gap: 12px;
    column-count: 5;
}

.picture-card {
    display: block;
    break-inside: avoid;
    width: 100%;
    margin-bottom: 12px;
    border-radius: 12px;
    border: 1px solid var(--mc-border);
    background: var(--mc-card-bg);
    overflow: hidden;
    cursor: pointer;
    transition: transform 0.22s ease, border-color 0.22s ease, box-shadow 0.22s ease;
}

.picture-card:hover {
    transform: translateY(-3px) scale(1.012);
    border-color: var(--mc-accent);
    box-shadow: 0 18px 38px var(--mc-shadow);
}

.picture-card.focused {
    border-color: var(--mc-accent);
    box-shadow: 0 0 0 2px var(--mc-accent-soft), 0 18px 38px var(--mc-shadow);
}

.picture-card.selected {
    border-color: rgba(52, 211, 153, 0.7);
    box-shadow: 0 0 0 2px rgba(52, 211, 153, 0.28);
}

.picture-card-image {
    position: relative;
    width: 100%;
    overflow: hidden;
    background:
        radial-gradient(circle at 30% 20%, var(--mc-card-bg), transparent 40%),
        linear-gradient(135deg, rgba(30, 41, 59, 0.9), rgba(15, 23, 42, 0.95));
}

.picture-card-image img {
    display: block;
    width: 100%;
    height: auto;
    object-fit: cover;
    transition: transform 0.4s ease, filter 0.3s ease;
}

.picture-card:hover .picture-card-image img {
    transform: scale(1.05);
    filter: brightness(1.04);
}

.picture-card-placeholder {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 180px;
    color: var(--mc-text-muted);
}

.picture-card-placeholder--loading {
    color: var(--mc-accent);
    animation: picture-pulse 1.6s ease-in-out infinite;
}

@keyframes picture-pulse {
    0%, 100% { opacity: 0.5; }
    50% { opacity: 1; }
}

.picture-card-check {
    position: absolute;
    top: 8px;
    left: 8px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    border: 1px solid rgba(255, 255, 255, 0.62);
    border-radius: 999px;
    background: rgba(248, 250, 252, 0.78);
    color: #0f172a;
    cursor: pointer;
    opacity: 0;
    backdrop-filter: blur(4px);
    transition: opacity 0.2s ease, transform 0.2s ease, color 0.2s ease;
}

.picture-card:hover .picture-card-check,
.picture-card.selected .picture-card-check {
    opacity: 1;
}

.picture-card-check.checked {
    color: #34d399;
}

.picture-card-check:hover {
    transform: scale(1.12);
}

.picture-card-zoom {
    position: absolute;
    top: 50%;
    left: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 46px;
    height: 46px;
    border: 1px solid rgba(255, 255, 255, 0.62);
    border-radius: 999px;
    background: rgba(248, 250, 252, 0.72);
    color: #0f172a;
    cursor: pointer;
    opacity: 0;
    transform: translate(-50%, -50%) scale(0.8);
    backdrop-filter: blur(6px);
    transition: opacity 0.22s ease, transform 0.22s ease, background 0.22s ease;
}

.picture-card:hover .picture-card-zoom {
    opacity: 1;
    transform: translate(-50%, -50%) scale(1);
}

.picture-card-zoom:hover {
    background: rgba(255, 255, 255, 0.9);
    border-color: var(--mc-accent);
}

.picture-page--dark .picture-card-check,
.picture-page--dark .picture-card-zoom {
    border-color: rgba(255, 255, 255, 0.22);
    background: rgba(16, 25, 42, 0.68);
    color: rgba(255, 255, 255, 0.88);
}

.picture-page--dark .picture-card-zoom:hover {
    background: rgba(18, 32, 57, 0.9);
    border-color: var(--mc-accent);
}

.picture-card-overlay {
    position: absolute;
    bottom: 0;
    left: 0;
    right: 0;
    padding: 22px 10px 8px;
    background: linear-gradient(to top, rgba(6, 10, 20, 0.78), rgba(6, 10, 20, 0.34) 58%, transparent);
    opacity: 0;
    transform: translateY(8px);
    transition: opacity 0.25s ease, transform 0.25s ease;
    pointer-events: none;
}

.picture-card:hover .picture-card-overlay {
    opacity: 1;
    transform: translateY(0);
}

.picture-card-name {
    color: #f8fafc;
    font-size: 12px;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.picture-card-sub {
    margin-top: 2px;
    color: rgba(255, 255, 255, 0.72);
    font-size: 11px;
}

.picture-pagination {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    justify-content: flex-start;
    gap: 6px;
    width: fit-content;
    margin-top: auto;
    padding-top: 10px;
}

.picture-pager-btn {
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

.picture-pager-btn:hover:not(:disabled) {
    background: var(--mc-accent-soft);
    border-color: var(--mc-border-active);
    color: var(--mc-text);
    transform: scale(1.05);
}

.picture-pager-btn:disabled {
    cursor: not-allowed;
    opacity: 0.38;
}

.picture-pager-info {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 30px;
    gap: 4px;
    min-width: 64px;
    padding: 0 10px;
    border: 1px solid var(--mc-border);
    border-radius: 999px;
    background: rgba(248, 250, 252, 0.78);
    color: #0f172a;
    font-size: 12px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
}

.picture-pager-input {
    width: 42px;
    height: 24px;
    border: 1px solid rgba(15, 23, 42, 0.12);
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.72);
    color: #0f172a;
    font: inherit;
    font-variant-numeric: tabular-nums;
    outline: none;
    text-align: center;
}

.picture-pager-input:focus {
    background: rgba(56, 189, 248, 0.16);
    border-color: rgba(56, 189, 248, 0.42);
}

.picture-pager-input::-webkit-outer-spin-button,
.picture-pager-input::-webkit-inner-spin-button {
    margin: 0;
    appearance: none;
}

.picture-pager-total {
    color: rgba(15, 23, 42, 0.62);
    font-variant-numeric: tabular-nums;
}

.picture-detail-scroll {
    flex: 1 1 auto;
    min-height: 0;
}

.picture-detail-preview {
    position: relative;
    width: 100%;
    border-radius: 10px;
    overflow: hidden;
    background:
        radial-gradient(circle at 30% 20%, var(--mc-card-bg), transparent 40%),
        linear-gradient(135deg, rgba(30, 41, 59, 0.9), rgba(15, 23, 42, 0.95));
    cursor: zoom-in;
    margin-bottom: 12px;
}

.picture-detail-preview img {
    display: block;
    width: 100%;
    height: auto;
    max-height: 320px;
    object-fit: contain;
    transition: transform 0.3s ease;
}

.picture-detail-preview:hover img {
    transform: scale(1.03);
}

.picture-detail-placeholder {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 220px;
    color: var(--mc-text-muted);
}

.picture-detail-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-bottom: 14px;
}

.picture-info-title {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 14px 0 8px;
    color: var(--mc-accent);
    font-size: 13px;
    font-weight: 600;
}

.picture-info-block {
    display: grid;
    gap: 6px;
    padding: 10px 12px;
    border: 1px solid var(--mc-border);
    border-radius: 10px;
    background: var(--mc-card-bg);
}

.picture-info-row {
    display: grid;
    grid-template-columns: 72px minmax(0, 1fr);
    gap: 10px;
    align-items: baseline;
    font-size: 12px;
}

.picture-info-key {
    color: var(--mc-text-muted);
    flex-shrink: 0;
}

.picture-info-val {
    color: var(--mc-text);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
}

.picture-info-link {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: var(--mc-accent);
    text-decoration: none;
    transition: color 0.2s ease;
}

.picture-info-link:hover {
    color: #7dd3fc;
    text-decoration: underline;
}

.picture-modal-field {
    display: flex;
    flex-direction: column;
    gap: 8px;
}

.picture-modal-label {
    color: var(--mc-text);
    font-size: 14px;
    font-weight: 500;
}

.picture-modal-hint {
    margin-left: 6px;
    color: var(--mc-text-muted);
    font-size: 12px;
    font-weight: 400;
}

.picture-modal-form {
    display: flex;
    flex-direction: column;
    gap: 14px;
    margin-top: 4px;
}

.picture-modal-warn {
    color: var(--mc-text-muted);
    font-size: 12px;
    line-height: 1.6;
}

.picture-danger-text {
    color: #fca5a5;
    font-weight: 600;
}

.picture-modal-subtitle {
    color: var(--mc-text-muted);
    font-size: 12px;
    margin-bottom: 8px;
}

.picture-modal-actions {
    display: flex;
    justify-content: flex-end;
    gap: 12px;
    margin-top: 20px;
}

.picture-modal--tree .picture-modal-tree-scroll {
    max-height: 320px;
    border: 1px solid var(--mc-border);
    border-radius: 10px;
    background: var(--mc-card-bg);
}

.picture-modal--illustration {
    width: min(560px, 94vw) !important;
}

.picture-illustration-file {
    min-height: 34px;
    display: flex;
    align-items: center;
    padding: 8px 10px;
    border: 1px solid var(--mc-border);
    border-radius: 10px;
    background: var(--mc-card-bg);
    color: var(--mc-text-secondary);
    font-size: 13px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.picture-illustration-style-group {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
}

.picture-illustration-status {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 9px 10px;
    border-radius: 10px;
    border: 1px solid var(--mc-border);
    background: var(--mc-card-bg);
    color: var(--mc-text-secondary);
    font-size: 13px;
}

.picture-illustration-status--generating {
    border-color: var(--mc-border-active);
    color: var(--mc-accent);
}

.picture-illustration-status--success {
    border-color: rgba(52, 211, 153, 0.45);
    color: #34d399;
}

.picture-illustration-status--failed {
    border-color: rgba(248, 113, 113, 0.45);
    color: #f87171;
}

.picture-illustration-result {
    overflow: hidden;
    border: 1px solid var(--mc-border);
    border-radius: 12px;
    background: var(--mc-card-bg);
}

.picture-illustration-result img {
    display: block;
    width: 100%;
    max-height: min(52vh, 520px);
    object-fit: contain;
}

.picture-modal-tree {
    display: grid;
    gap: 2px;
    padding: 6px;
}

.picture-modal-tree-item {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 7px 8px;
    border-radius: 8px;
    border: 1px solid transparent;
    background: transparent;
    color: var(--mc-text);
    cursor: pointer;
    transition: background 0.2s ease, border-color 0.2s ease, transform 0.2s ease;
}

.picture-modal-tree-item:hover {
    background: var(--mc-card-bg-hover);
    border-color: var(--mc-border-active);
    transform: translateX(2px);
}

.picture-modal-tree-item.active {
    background: var(--mc-accent-soft);
    border-color: var(--mc-accent);
    color: var(--mc-text);
}

.picture-modal-tree-check {
    margin-left: auto;
    color: #34d399;
}

.picture-lightbox {
    position: fixed;
    inset: 0;
    z-index: 1000;
    display: flex;
    flex-direction: column;
    height: 100dvh;
    max-height: 100dvh;
    overflow: hidden;
    background: rgba(6, 10, 20, 0.96);
    color: #f8fafc;
}

.picture-lightbox-bg {
    position: absolute;
    inset: -60px;
    z-index: 0;
    overflow: hidden;
}

.picture-lightbox-bg img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    filter: blur(64px) saturate(1.6) brightness(0.45);
    transform: scale(1.2);
}

.picture-lightbox-overlay {
    position: absolute;
    inset: 0;
    z-index: 1;
    background: linear-gradient(180deg, rgba(6, 10, 20, 0.45) 0%, rgba(6, 10, 20, 0.72) 60%, rgba(6, 10, 20, 0.88) 100%);
}

.picture-lightbox-close,
.picture-lightbox-nav {
    position: absolute;
    z-index: 10;
    display: flex;
    align-items: center;
    justify-content: center;
    border: 1px solid rgba(255, 255, 255, 0.22);
    border-radius: 999px;
    background: rgba(16, 25, 42, 0.6);
    color: rgba(255, 255, 255, 0.85);
    cursor: pointer;
    backdrop-filter: blur(9px);
    transition: background 0.2s ease, color 0.2s ease, border-color 0.2s ease, transform 0.2s ease;
}

.picture-lightbox-close {
    top: 20px;
    right: 20px;
    width: 42px;
    height: 42px;
}

.picture-lightbox-nav {
    top: 50%;
    transform: translateY(-50%);
    width: 48px;
    height: 48px;
}

.picture-lightbox-nav--prev { left: 20px; }
.picture-lightbox-nav--next { right: 20px; }

.picture-lightbox-close:hover,
.picture-lightbox-nav:hover:not(:disabled) {
    background: rgba(56, 189, 248, 0.16);
    border-color: rgba(56, 189, 248, 0.5);
    color: #fff;
}

.picture-lightbox-nav--prev:hover:not(:disabled) { transform: translateY(-50%) scale(1.06); }
.picture-lightbox-nav--next:hover:not(:disabled) { transform: translateY(-50%) scale(1.06); }

.picture-lightbox-nav:disabled {
    cursor: not-allowed;
    opacity: 0.35;
}

.picture-lightbox-stage {
    position: relative;
    z-index: 2;
    display: flex;
    align-items: center;
    justify-content: center;
    flex: 1 1 auto;
    min-height: 0;
    padding: 70px 90px 30px;
    overflow: hidden;
}

.picture-lightbox-image {
    display: block;
    max-width: 100%;
    max-height: 100%;
    object-fit: contain;
    border-radius: 8px;
    box-shadow: 0 24px 80px rgba(0, 0, 0, 0.6);
    user-select: none;
    -webkit-user-drag: none;
    touch-action: none;
    will-change: transform;
    animation: picture-lightbox-in 0.3s ease;
}

@keyframes picture-lightbox-in {
    from { opacity: 0; }
    to { opacity: 1; }
}

.picture-lightbox-controls {
    position: absolute;
    top: 20px;
    left: 50%;
    z-index: 11;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 4px;
    border: 1px solid rgba(255, 255, 255, 0.22);
    border-radius: 999px;
    background: rgba(16, 25, 42, 0.6);
    backdrop-filter: blur(9px);
    transform: translateX(-50%);
}

.picture-lightbox-ctrl {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    border: none;
    border-radius: 999px;
    background: transparent;
    color: rgba(255, 255, 255, 0.85);
    cursor: pointer;
    transition: background 0.2s ease, color 0.2s ease, transform 0.2s ease;
}

.picture-lightbox-ctrl:hover:not(:disabled) {
    background: rgba(56, 189, 248, 0.16);
    color: #fff;
    transform: scale(1.06);
}

.picture-lightbox-ctrl:active:not(:disabled) {
    transform: scale(0.94);
}

.picture-lightbox-ctrl:disabled {
    cursor: not-allowed;
    opacity: 0.38;
}

.picture-lightbox-zoom-value {
    min-width: 52px;
    text-align: center;
    color: #fff;
    font-size: 12px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
}

.picture-lightbox-empty {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 320px;
    height: 320px;
    color: rgba(255, 255, 255, 0.4);
}

.picture-lightbox-caption {
    position: relative;
    z-index: 2;
    flex-shrink: 0;
    text-align: center;
    padding: 6px 20px 28px;
}

.picture-lightbox-name {
    color: #fff;
    font-size: 16px;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 640px;
    margin: 0 auto;
}

.picture-lightbox-sub {
    margin-top: 4px;
    color: rgba(255, 255, 255, 0.72);
    font-size: 12px;
    display: flex;
    justify-content: center;
    flex-wrap: wrap;
    gap: 4px;
    font-variant-numeric: tabular-nums;
}

.picture-lightbox-pos {
    margin-left: 8px;
    color: var(--mc-text-muted);
}

.picture-lightbox-enter-active,
.picture-lightbox-leave-active {
    transition: opacity 0.35s ease;
}

.picture-lightbox-enter-from,
.picture-lightbox-leave-to {
    opacity: 0;
}

@media (max-width: 1400px) {
    .picture-gallery { column-count: 4; }
}

@media (max-width: 1280px) {
    .picture-grid {
        grid-template-columns: 220px minmax(0, 1fr) 300px;
    }
}

@media (max-width: 1180px) {
    .picture-page {
        height: 100%;
        min-height: 0;
        overflow: hidden;
    }

    .picture-page-scroll {
        height: 100%;
        min-height: 0;
    }

    .picture-shell {
        flex: 0 0 auto;
        min-height: 100%;
        overflow: hidden;
    }

    .picture-grid {
        grid-template-columns: 1fr;
        flex: 0 0 auto;
        min-height: 0;
        height: auto;
    }

    .picture-tree-scroll {
        max-height: 260px;
    }

    .picture-detail-scroll {
        max-height: 560px;
    }

    .picture-gallery { column-count: 4; }
}

@media (max-width: 900px) {
    .picture-gallery { column-count: 3; }
}

@media (max-width: 620px) {
    .picture-shell {
        padding: 10px;
        gap: 10px;
    }

    .picture-tree-panel {
        max-height: 320px;
        overflow: hidden;
    }

    .picture-tree-scroll {
        max-height: 220px;
    }

    .picture-gallery-panel {
        max-height: 520px;
        overflow: hidden;
    }

    .picture-gallery-scroll {
        max-height: 410px;
    }

    .picture-topbar {
        padding: 10px;
    }

    .picture-sort-label {
        display: none;
    }

    .picture-sort-btn {
        padding: 0 8px;
    }

    .picture-gallery { column-count: 2; }

    .picture-lightbox-stage {
        padding: 60px 16px 16px;
    }

    .picture-lightbox-nav {
        width: 38px;
        height: 38px;
    }

    .picture-lightbox-nav--prev { left: 10px; }
    .picture-lightbox-nav--next { right: 10px; }
}

@media (prefers-reduced-motion: reduce) {
    .picture-card,
    .picture-tree-item,
    .picture-action-btn,
    .picture-pager-btn,
    .picture-chip-btn,
    .picture-lightbox-image {
        transition: none;
    }
}
</style>

<style>
.picture-page .n-input,
.picture-page .n-input .n-input-wrapper {
    --n-border-radius: 10px !important;
    --n-color: var(--mc-card-bg) !important;
    --n-color-focus: var(--mc-card-bg-hover) !important;
    --n-text-color: var(--mc-text) !important;
    --n-placeholder-color: var(--mc-text-muted) !important;
    --n-border: 1px solid var(--mc-border) !important;
    --n-border-hover: 1px solid var(--mc-border-active) !important;
    --n-border-focus: 1px solid var(--mc-border-active) !important;
    --n-box-shadow-focus: 0 0 0 2px var(--mc-accent-soft) !important;
    --n-caret-color: var(--mc-accent) !important;
    box-shadow: var(--mc-highlight);
}

.picture-page .n-input .n-input__input-el {
    color: var(--mc-text);
}

.picture-page .n-button {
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

.picture-page .n-button--primary-type {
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

.picture-page .n-button:hover:not(.n-button--disabled) {
    transform: translateY(-1px);
}

.picture-page .n-button:active:not(.n-button--disabled) {
    transform: translateY(0) scale(0.98);
}

.picture-page .n-button--circle {
    --n-border-radius: 999px !important;
}

.picture-page .n-spin-container,
.picture-page .n-spin-content {
    min-height: 0;
}

.picture-page .picture-panel > .n-spin-container,
.picture-page .picture-panel > .n-spin-container > .n-spin-content {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-height: 0;
}

.picture-page .picture-global-search-scroll {
    height: auto !important;
    max-height: calc(min(72vh, 560px) - 64px) !important;
}

.picture-page .picture-global-search-scroll .n-scrollbar-container {
    height: auto !important;
    max-height: calc(min(72vh, 560px) - 64px) !important;
}

.picture-page .picture-tree-scroll .n-scrollbar-rail--vertical {
    right: -1px !important;
}

.picture-lightbox-scroll-lock {
    overflow: hidden !important;
}

.picture-page .n-empty {
    color: var(--mc-text-secondary);
}

.picture-page .n-tag {
    cursor: pointer;
    transition: filter 0.2s ease, transform 0.2s ease;
}

.picture-page .n-tag:hover {
    transform: scale(1.03);
    filter: brightness(1.08) saturate(1.03);
}

.picture-page .n-checkbox {
    --n-color: var(--mc-card-bg) !important;
    --n-color-checked: var(--mc-accent) !important;
    --n-border: 1px solid var(--mc-border) !important;
    --n-border-checked: 1px solid var(--mc-accent) !important;
    --n-text-color: var(--mc-text) !important;
}

.picture-modal-wrap .n-modal-mask {
    background-color: rgba(0, 0, 0, 0.55) !important;
}

.picture-modal {
    position: relative;
    width: min(480px, 92vw) !important;
    --n-border-radius: 14px !important;
    --n-color: var(--mc-panel-bg) !important;
    --n-color-modal: var(--mc-panel-bg) !important;
    --n-color-popover: var(--mc-panel-bg) !important;
    --n-border-color: var(--mc-border-strong) !important;
    --n-text-color: var(--mc-text) !important;
    --n-title-text-color: var(--mc-text) !important;
    --n-title-font-weight: 600 !important;
    backdrop-filter: blur(28px) saturate(1.3);
    border: 1px solid var(--mc-border-strong) !important;
    box-shadow:
        var(--mc-highlight),
        inset 0 0 60px rgba(56, 189, 248, 0.03),
        0 24px 80px rgba(0, 0, 0, 0.5) !important;
}

.picture-modal--tree {
    width: min(520px, 94vw) !important;
}

.picture-modal::before {
    content: "";
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background: radial-gradient(circle at 30% 10%, var(--mc-accent-soft), transparent 50%);
    pointer-events: none;
}

.picture-modal .n-input,
.picture-modal .n-input .n-input-wrapper {
    --n-border-radius: 10px !important;
    --n-color: var(--mc-card-bg) !important;
    --n-color-focus: var(--mc-card-bg-hover) !important;
    --n-text-color: var(--mc-text) !important;
    --n-placeholder-color: var(--mc-text-muted) !important;
    --n-border: 1px solid var(--mc-border) !important;
    --n-border-hover: 1px solid var(--mc-border-active) !important;
    --n-border-focus: 1px solid var(--mc-border-active) !important;
    --n-box-shadow-focus: 0 0 0 2px var(--mc-accent-soft) !important;
    --n-caret-color: var(--mc-accent) !important;
    --n-count-text-color: var(--mc-text-muted) !important;
    box-shadow: var(--mc-highlight);
}

.picture-modal .n-input .n-input__input-el {
    color: var(--mc-text);
}

.picture-modal .n-input-wrapper {
    background: var(--mc-card-bg);
}

.picture-modal .n-radio {
    --n-text-color: var(--mc-text-secondary) !important;
    --n-text-color-active: var(--mc-text) !important;
}

.picture-modal .n-radio .n-radio__dot {
    --n-color: var(--mc-card-bg) !important;
    --n-color-active: var(--mc-accent) !important;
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

.picture-modal .n-button--error-type {
    --n-color: #ef4444 !important;
    --n-color-hover: #f87171 !important;
    --n-color-pressed: #dc2626 !important;
    --n-border: 1px solid #ef4444 !important;
    --n-border-hover: 1px solid #f87171 !important;
    --n-border-pressed: 1px solid #dc2626 !important;
    --n-text-color: #ffffff !important;
    --n-text-color-hover: #ffffff !important;
    --n-text-color-pressed: #ffffff !important;
    box-shadow: 0 14px 28px -14px rgba(239, 68, 68, 0.9), var(--mc-highlight);
}

.picture-modal .n-button:hover:not(.n-button--disabled) {
    transform: translateY(-1px);
}

.picture-modal .n-button:active:not(.n-button--disabled) {
    transform: translateY(0) scale(0.98);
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

.picture-modal .n-card-header {
    border-bottom: 1px solid var(--mc-border) !important;
    padding-bottom: 14px !important;
}

.picture-lightbox .n-spin-container,
.picture-lightbox .n-spin-content {
    min-height: 0;
    width: 100%;
}

.picture-lightbox .n-spin-content {
    display: flex;
    align-items: center;
    justify-content: center;
}
</style>

