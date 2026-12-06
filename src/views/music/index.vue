<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { Icon } from "@iconify/vue";
import { NScrollbar } from "naive-ui";
import MarkdownIt from "markdown-it";
import {
    addMusicPlaylistTrackApi,
    createMusicPlaylistApi,
    deleteMusicPlaylistApi,
    getMusicSummaryApi,
    getMusicProgressApi,
    getMusicTrackApi,
    listMusicAlbumsApi,
    listMusicPlaylistApi,
    listMusicPlaylistTracksApi,
    pageMusicApi,
    removeMusicPlaylistTrackApi,
    updateMusicPlaylistApi,
    updateMusicProgressApi
} from "@/apis";
import type { MusicAlbum, MusicArtist, MusicFile, MusicPlaylist, MusicTrack } from "@/interface";
import { useThemeStore } from "@/store";
import { useBasicLayout } from "@/composables";
import { useMusicSummarySocket } from "@/composables/useMusicSummarySocket";
import type { MusicSummaryStatus, MusicSummaryWsMessage } from "@/composables/useMusicSummarySocket";

const theme = useThemeStore();
const { isMobile } = useBasicLayout();
const apiBaseUrl = (import.meta.env.VITE_APP_INTERFACE_URL || "/").replace(/\/?$/, "/");
const md = new MarkdownIt();
const pageScrollComponent = computed(() => isMobile.value ? NScrollbar : "div");
const pageScrollClass = computed(() => isMobile.value ? "music-page-scroll" : "music-page-static");
const summaryDrawerWidth = computed(() => isMobile.value ? "100vw" : "30vw");

const loading = ref(false);
const tracks = ref<MusicTrack[]>([]);
const currentPage = ref(1);
const pageInput = ref("1");
const pageSize = ref(18);
const totalItems = ref(0);
const searchQuery = ref("");
const imageErrorMap = ref<Record<number, boolean>>({});
const hoveredTrackId = ref<number | null>(null);
const selectedTrackId = ref<number | null>(null);
const selectedTrack = ref<MusicTrack | null>(null);
const albums = ref<MusicAlbum[]>([]);
const selectedAlbum = ref<MusicAlbum | null>(null);
const selectedArtists = ref<MusicArtist[]>([]);
const selectedFiles = ref<MusicFile[]>([]);
const selectedLyric = ref("");
const detailLoading = ref(false);
const audioRef = ref<HTMLAudioElement | null>(null);
const audioReady = ref(false);
const audioPlaying = ref(false);
const audioCurrent = ref(0);
const audioDuration = ref(0);
const restoringProgress = ref(false);
const progressSaving = ref(false);
const summaryDrawerVisible = ref(false);
const summaryContent = ref("");
const summaryHtml = computed(() => md.render(summaryContent.value));
const activeSummaryTrackId = ref<number | null>(null);
const summaryStatus = ref<MusicSummaryStatus | null>(null);
const summaryRequesting = ref(false);
const summaryRequestingTrackId = ref<number | null>(null);
const summaryLoading = computed(() => summaryRequesting.value || summaryStatus.value === "GENERATING");
let summaryRequestSeq = 0;
let summaryCloseTimer: ReturnType<typeof setTimeout> | null = null;

type PlayMode = "sequential" | "loop" | "single" | "shuffle";
const PLAY_MODE_ICONS: Record<PlayMode, string> = {
    sequential: "material-symbols:playlist-play-rounded",
    loop: "material-symbols:repeat-rounded",
    single: "material-symbols:repeat-one-rounded",
    shuffle: "material-symbols:shuffle-rounded"
};
const PLAY_MODE_TIPS: Record<PlayMode, string> = {
    sequential: "顺序播放",
    loop: "列表循环",
    single: "单曲循环",
    shuffle: "随机播放"
};
const PLAY_MODE_ORDER: PlayMode[] = ["sequential", "loop", "single", "shuffle"];
const COMPLETED_PROGRESS_EPSILON = 1.25;
const playMode = ref<PlayMode>("loop");
const playQueueSource = ref<"all" | "playlist">("all");
const playlistLoading = ref(false);
const playlists = ref<MusicPlaylist[]>([]);
const activePlaylistId = ref<number | null>(null);
const activePlaylistTracks = ref<MusicTrack[]>([]);
const playlistTracksLoading = ref(false);
const playlistModalVisible = ref(false);
const playlistSubmitting = ref(false);
const playlistEditingId = ref<number | null>(null);
const playlistForm = ref({
    playlistName: "",
    description: ""
});
let searchTimer: ReturnType<typeof setTimeout> | null = null;
let progressTimer: ReturnType<typeof setInterval> | null = null;
let userScrollTimer: ReturnType<typeof setTimeout> | null = null;

interface LyricLine {
    time: number;
    text: string;
}

const lyricLines = ref<LyricLine[]>([]);
const lyricListRef = ref<HTMLElement | null>(null);
const fullScreenLyricListRef = ref<HTMLElement | null>(null);
const userScrolling = ref(false);
const fullScreenUserScrolling = ref(false);
let fullScreenUserScrollTimer: ReturnType<typeof setTimeout> | null = null;
const fullScreenMode = ref(false);
let lockedScrollContainer: HTMLElement | null = null;

function setFullScreenScrollLock(locked: boolean): void {
    if (typeof document === "undefined") return;
    if (locked) {
        lockedScrollContainer = document.querySelector(".mc-content");
        lockedScrollContainer?.classList.add("music-fullscreen-scroll-lock");
        return;
    }
    lockedScrollContainer?.classList.remove("music-fullscreen-scroll-lock");
    lockedScrollContainer = null;
}

watch(fullScreenMode, async (val) => {
    setFullScreenScrollLock(val);
    if (val) {
        fullScreenUserScrolling.value = false;
        if (fullScreenUserScrollTimer) {
            clearTimeout(fullScreenUserScrollTimer);
            fullScreenUserScrollTimer = null;
        }
        await nextTick();
        scrollLyricToList(fullScreenLyricListRef.value, false, activeLyricIndex.value, "fs-lyric-line-");
    }
});

function parseLrc(raw: string): LyricLine[] {
    if (!raw) return [];
    const lines: LyricLine[] = [];
    const timeRegex = /\[(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?\]/g;
    for (const rawLine of raw.split("\n")) {
        const trimmed = rawLine.trim();
        if (!trimmed) continue;
        const times: number[] = [];
        let match: RegExpExecArray | null;
        timeRegex.lastIndex = 0;
        while ((match = timeRegex.exec(trimmed)) !== null) {
            const min = parseInt(match[1], 10);
            const sec = parseInt(match[2], 10);
            const ms = match[3] ? parseInt(match[3].padEnd(3, "0"), 10) : 0;
            times.push(min * 60 + sec + ms / 1000);
        }
        const text = trimmed.replace(timeRegex, "").trim();
        if (text && times.length > 0) {
            for (const t of times) {
                lines.push({ time: t, text });
            }
        }
    }
    lines.sort((a, b) => a.time - b.time);
    return lines;
}

const activeLyricIndex = computed(() => {
    const current = audioCurrent.value;
    const lines = lyricLines.value;
    if (!lines.length || current <= 0) return -1;
    for (let i = lines.length - 1; i >= 0; i--) {
        if (lines[i].time <= current) return i;
    }
    return -1;
});

function seekToLyric(line: LyricLine): void {
    if (!audioRef.value || !Number.isFinite(line.time)) return;
    audioRef.value.currentTime = line.time;
    audioCurrent.value = line.time;
}

function onLyricPointerDown(): void {
    userScrolling.value = true;
    if (userScrollTimer) clearTimeout(userScrollTimer);
    userScrollTimer = setTimeout(() => {
        userScrolling.value = false;
    }, 4000);
}

function onFullScreenLyricPointerDown(): void {
    fullScreenUserScrolling.value = true;
    if (fullScreenUserScrollTimer) clearTimeout(fullScreenUserScrollTimer);
    fullScreenUserScrollTimer = setTimeout(() => {
        fullScreenUserScrolling.value = false;
    }, 4000);
}

function scrollLyricToList(listRef: HTMLElement | null, userScroll: boolean, idx: number, idPrefix = "lyric-line-"): void {
    if (userScroll || idx < 0) return;
    const el = document.getElementById(`${idPrefix}${idx}`);
    const container = listRef?.closest(".n-scrollbar-container") as HTMLElement | null;
    if (!el || !container) return;
    const containerRect = container.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    const targetTop = container.scrollTop + elRect.top - containerRect.top - containerRect.height / 2 + elRect.height / 2;
    container.scrollTo({ top: Math.max(0, targetTop), behavior: "smooth" });
}

watch(activeLyricIndex, (idx) => {
    scrollLyricToList(lyricListRef.value, userScrolling.value, idx);
    if (fullScreenMode.value) {
        scrollLyricToList(fullScreenLyricListRef.value, fullScreenUserScrolling.value, idx, "fs-lyric-line-");
    }
});

watch(selectedLyric, (raw) => {
    lyricLines.value = parseLrc(raw);
});
const selectedArtistText = computed(() => {
    if (selectedArtists.value.length === 0) {
        return "未知歌手";
    }
    return selectedArtists.value.map(item => item.artistName).join(" / ");
});

const selectedAlbumText = computed(() => selectedAlbum.value?.albumName || "未知专辑");
const audioSource = computed(() => selectedTrackId.value ? `${apiBaseUrl}music/music-file/audio/by-track/${selectedTrackId.value}` : "");
const activePlaylist = computed(() => playlists.value.find(item => item.id === activePlaylistId.value) || null);
const hasSelectedTrack = computed(() => selectedTrackId.value !== null && selectedTrack.value !== null);
const canPlay = computed(() => hasSelectedTrack.value && selectedFiles.value.length > 0);
const coverVeilStyle = computed(() => {
    if (!hasCover(selectedTrack.value)) {
        return {};
    }
    return {
        '--cover-veil': `url('${selectedTrack.value?.coverUrl}')`
    };
});
const totalPages = computed(() => Math.max(1, Math.ceil(totalItems.value / pageSize.value)));
const canPrevPage = computed(() => currentPage.value > 1);
const canNextPage = computed(() => currentPage.value < totalPages.value);
const albumNameMap = computed(() => {
    const map = new Map<number, string>();
    for (const album of albums.value) {
        map.set(album.id, album.albumName);
    }
    return map;
});
const displayTracks = computed(() => activePlaylistId.value === null ? tracks.value : activePlaylistTracks.value);
const galleryLoading = computed(() => activePlaylistId.value === null ? loading.value : playlistTracksLoading.value);
const galleryTitle = computed(() => activePlaylist.value?.playlistName || "曲目画廊");
const gallerySubtitle = computed(() => activePlaylist.value ? "当前显示歌单内曲目，再次点击歌单可返回全部音乐。" : "全部音乐，悬浮曲目可加入歌单。");
const galleryBadgeText = computed(() => activePlaylistId.value === null ? `${tracks.value.length} / ${totalItems.value}` : `${activePlaylistTracks.value.length} 首`);
const playlistDropdownOptions = computed(() => playlists.value.map(item => ({
    label: item.playlistName,
    key: item.id
})));

function formatDuration(value: number | null | undefined): string {
    const seconds = Number(value || 0);
    if (!Number.isFinite(seconds) || seconds <= 0) {
        return "--:--";
    }
    const minute = Math.floor(seconds / 60);
    const second = Math.floor(seconds % 60);
    return `${String(minute).padStart(2, "0")}:${String(second).padStart(2, "0")}`;
}

function getTrackAlbumName(track: MusicTrack): string {
    if (!track.albumId) {
        return "未知专辑";
    }
    return albumNameMap.value.get(track.albumId) || "未知专辑";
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

function markImageError(id: number): void {
    imageErrorMap.value = {
        ...imageErrorMap.value,
        [id]: true
    };
}

function hasCover(track: MusicTrack | null): boolean {
    if (!track) {
        return false;
    }
    return Boolean(track.coverUrl) && !imageErrorMap.value[track.id];
}

function handleTrackMouseEnter(trackId: number): void {
    hoveredTrackId.value = trackId;
}

function clearTrackHover(): void {
    hoveredTrackId.value = null;
}

function applySummaryState(summary: { status: MusicSummaryStatus; result: string | null }) {
    summaryStatus.value = summary.status;
    if (summary.status === "SUCCESS") {
        summaryContent.value = summary.result || "";
        return;
    }
    summaryContent.value = "";
}

async function fetchSummarySnapshot(trackId: number) {
    if (summaryRequestingTrackId.value === trackId) {
        return;
    }

    const requestId = ++summaryRequestSeq;
    summaryRequesting.value = true;
    summaryRequestingTrackId.value = trackId;

    try {
        const summary = await getMusicSummaryApi(trackId);
        if (requestId !== summaryRequestSeq || activeSummaryTrackId.value !== trackId) {
            return;
        }
        applySummaryState(summary);
    } catch (error) {
        if (requestId !== summaryRequestSeq || activeSummaryTrackId.value !== trackId) {
            return;
        }
        summaryStatus.value = "FAILED";
        summaryContent.value = "";
    } finally {
        if (requestId === summaryRequestSeq) {
            summaryRequesting.value = false;
            summaryRequestingTrackId.value = null;
        }
    }
}

function handleMusicSummaryClick(trackId: number): void {
    summaryDrawerVisible.value = true;
    activeSummaryTrackId.value = trackId;
    summaryStatus.value = "GENERATING";
    summaryContent.value = "";
    fetchSummarySnapshot(trackId);
}

function retrySummary(): void {
    if (activeSummaryTrackId.value === null) {
        return;
    }
    summaryStatus.value = "GENERATING";
    summaryContent.value = "";
    fetchSummarySnapshot(activeSummaryTrackId.value);
}

function handleSummaryWsMessage(message: MusicSummaryWsMessage) {
    if (!summaryDrawerVisible.value || activeSummaryTrackId.value === null) {
        return;
    }
    if (message.trackId !== activeSummaryTrackId.value) {
        return;
    }
    summaryRequestSeq += 1;
    summaryRequesting.value = false;
    summaryRequestingTrackId.value = null;
    applySummaryState({
        status: message.status,
        result: message.result
    });
}

function handleSummarySocketOpen(isReconnect: boolean) {
    if (!isReconnect || !summaryDrawerVisible.value || activeSummaryTrackId.value === null) {
        return;
    }
    fetchSummarySnapshot(activeSummaryTrackId.value);
}

useMusicSummarySocket(handleSummaryWsMessage, handleSummarySocketOpen);

async function fetchTracks(): Promise<void> {
    loading.value = true;
    try {
        const result = await pageMusicApi({
            page: currentPage.value,
            pageSize: pageSize.value,
            query: searchQuery.value.trim()
        });
        tracks.value = Array.isArray(result.records) ? result.records : [];
        totalItems.value = result.total || 0;
    } catch (error) {
        tracks.value = [];
        totalItems.value = 0;
        console.error(error);
    } finally {
        loading.value = false;
    }
}

async function fetchAlbums(): Promise<void> {
    try {
        const result = await listMusicAlbumsApi();
        albums.value = Array.isArray(result) ? result : [];
    } catch (error) {
        albums.value = [];
        console.error(error);
    }
}

function handleSearch(): void {
    if (searchTimer) {
        clearTimeout(searchTimer);
        searchTimer = null;
    }
    currentPage.value = 1;
    fetchTracks();
}

function clearSearch(): void {
    searchQuery.value = "";
    handleSearch();
}

function handlePageChange(page: number): void {
    currentPage.value = Math.min(Math.max(1, page), totalPages.value);
    fetchTracks();
}

function handlePageInputSubmit(): void {
    const page = Number.parseInt(pageInput.value, 10);
    if (!Number.isFinite(page)) {
        pageInput.value = String(currentPage.value);
        return;
    }
    handlePageChange(page);
}

function setDetailEmpty(track: MusicTrack): void {
    selectedTrack.value = track;
    selectedAlbum.value = null;
    selectedArtists.value = [];
    selectedFiles.value = [];
    selectedLyric.value = "";
}

async function selectTrack(track: MusicTrack): Promise<void> {
    if (selectedTrackId.value === track.id) {
        return;
    }
    playQueueSource.value = activePlaylistId.value !== null ? "playlist" : "all";
    selectedTrackId.value = track.id;
    setDetailEmpty(track);
    audioReady.value = false;
    audioPlaying.value = false;
    audioCurrent.value = 0;
    audioDuration.value = Number(track.durationSec || 0);
    detailLoading.value = true;

    try {
        const detail = await getMusicTrackApi(track.id);
        selectedTrack.value = detail.track || track;
        selectedAlbum.value = detail.album || null;
        selectedArtists.value = Array.isArray(detail.artists) ? detail.artists : [];
        selectedFiles.value = Array.isArray(detail.files) ? detail.files : [];
        selectedLyric.value = detail.lyric?.content || "";
        userScrolling.value = false;
        if (userScrollTimer) {
            clearTimeout(userScrollTimer);
            userScrollTimer = null;
        }
        await nextTick();
        const audio = audioRef.value;
        audio?.load();
        await waitForAudioMetadata(audio);
        await restoreProgress(track.id);
        audioRef.value?.play();
    } catch (error) {
        console.error(error);
    } finally {
        detailLoading.value = false;
    }
}

function waitForAudioMetadata(audio: HTMLAudioElement | null): Promise<void> {
    if (!audio || audio.readyState >= HTMLMediaElement.HAVE_METADATA) {
        return Promise.resolve();
    }
    return new Promise(resolve => {
        let timer: ReturnType<typeof setTimeout> | null = null;
        const cleanup = () => {
            if (timer) {
                clearTimeout(timer);
                timer = null;
            }
            audio.removeEventListener("loadedmetadata", handleDone);
            audio.removeEventListener("error", handleDone);
            audio.removeEventListener("abort", handleDone);
        };
        const handleDone = () => {
            cleanup();
            resolve();
        };
        audio.addEventListener("loadedmetadata", handleDone, { once: true });
        audio.addEventListener("error", handleDone, { once: true });
        audio.addEventListener("abort", handleDone, { once: true });
        timer = setTimeout(handleDone, 2500);
    });
}

function isCompletedProgress(progressSeconds: number, durationSeconds: number): boolean {
    return durationSeconds > 0 && progressSeconds >= Math.max(0, durationSeconds - COMPLETED_PROGRESS_EPSILON);
}

async function restoreProgress(trackId: number): Promise<void> {
    restoringProgress.value = true;
    try {
        const progress = await getMusicProgressApi(trackId);
        const seconds = Number(progress?.progress || 0);
        if (Number.isFinite(seconds) && seconds > 0) {
            await nextTick();
            if (audioRef.value) {
                const duration = audioRef.value.duration || selectedTrack.value?.durationSec || 0;
                if (isCompletedProgress(seconds, duration)) {
                    audioRef.value.currentTime = 0;
                    audioCurrent.value = 0;
                } else {
                    audioRef.value.currentTime = seconds;
                    audioCurrent.value = seconds;
                }
            }
        }
    } catch (error) {
        console.error(error);
    } finally {
        restoringProgress.value = false;
    }
}

async function playSelected(): Promise<void> {
    if (!audioRef.value || !canPlay.value) {
        return;
    }
    try {
        await audioRef.value.play();
    } catch (error) {
        console.error(error);
        window.$message?.error?.("播放失败，请检查音频文件");
    }
}

function pauseSelected(): void {
    audioRef.value?.pause();
}

function togglePlay(): void {
    if (audioPlaying.value) {
        pauseSelected();
        return;
    }
    playSelected();
}

function cyclePlayMode(): void {
    const idx = PLAY_MODE_ORDER.indexOf(playMode.value);
    playMode.value = PLAY_MODE_ORDER[(idx + 1) % PLAY_MODE_ORDER.length];
}

const playQueue = computed<MusicTrack[]>(() => {
    return playQueueSource.value === "playlist" ? activePlaylistTracks.value : tracks.value;
});

function getNextTrackIndex(): number {
    const queue = playQueue.value;
    if (!selectedTrackId.value || queue.length === 0) return -1;
    const currentIdx = queue.findIndex(t => t.id === selectedTrackId.value);
    if (currentIdx < 0) return 0;
    const mode = playMode.value;
    if (mode === "single") return currentIdx;
    if (mode === "shuffle") {
        if (queue.length <= 1) return 0;
        let next: number;
        do {
            next = Math.floor(Math.random() * queue.length);
        } while (next === currentIdx);
        return next;
    }
    return (currentIdx + 1) % queue.length;
}

function getPrevTrackIndex(): number {
    const queue = playQueue.value;
    if (!selectedTrackId.value || queue.length === 0) return -1;
    const currentIdx = queue.findIndex(t => t.id === selectedTrackId.value);
    if (currentIdx < 0) return 0;
    const mode = playMode.value;
    if (mode === "single") return currentIdx;
    if (mode === "shuffle") {
        if (queue.length <= 1) return 0;
        let next: number;
        do {
            next = Math.floor(Math.random() * queue.length);
        } while (next === currentIdx);
        return next;
    }
    return (currentIdx - 1 + queue.length) % queue.length;
}

async function playNext(): Promise<void> {
    const idx = getNextTrackIndex();
    if (idx < 0) return;
    const track = playQueue.value[idx];
    if (track) await selectTrack(track);
}

async function playPrev(): Promise<void> {
    const idx = getPrevTrackIndex();
    if (idx < 0) return;
    const track = playQueue.value[idx];
    if (track) await selectTrack(track);
}

function onAudioLoaded(): void {
    audioReady.value = true;
    audioDuration.value = audioRef.value?.duration || selectedTrack.value?.durationSec || 0;
}

function onAudioTimeUpdate(): void {
    audioCurrent.value = audioRef.value?.currentTime || 0;
}

function onAudioPlay(): void {
    audioPlaying.value = true;
}

function onAudioPause(): void {
    audioPlaying.value = false;
    saveProgress();
}

function onAudioEnded(): void {
    audioPlaying.value = false;
    saveProgress();
    if (playMode.value === "sequential") {
        const queue = playQueue.value;
        const currentIdx = queue.findIndex(t => t.id === selectedTrackId.value);
        if (currentIdx >= 0 && currentIdx < queue.length - 1) {
            playNext();
        }
    } else {
        playNext();
    }
}

function onSeek(value: number): void {
    if (!audioRef.value || !Number.isFinite(value)) {
        return;
    }
    audioRef.value.currentTime = value;
    audioCurrent.value = value;
    userScrolling.value = false;
    fullScreenUserScrolling.value = false;
    if (userScrollTimer) {
        clearTimeout(userScrollTimer);
        userScrollTimer = null;
    }
    if (fullScreenUserScrollTimer) {
        clearTimeout(fullScreenUserScrollTimer);
        fullScreenUserScrollTimer = null;
    }
    saveProgress();
}

async function saveProgress(): Promise<void> {
    if (!selectedTrackId.value || progressSaving.value) {
        return;
    }
    const progress = Math.floor(audioCurrent.value || 0);
    if (progress <= 0) {
        return;
    }
    progressSaving.value = true;
    try {
        await updateMusicProgressApi({
            mediaId: selectedTrackId.value,
            progress,
            subProgress: Math.floor((audioDuration.value || 0) * 1000)
        });
    } catch (error) {
        console.error(error);
    } finally {
        progressSaving.value = false;
    }
}

async function fetchPlaylists(): Promise<void> {
    playlistLoading.value = true;
    try {
        const result = await listMusicPlaylistApi();
        playlists.value = Array.isArray(result) ? result : [];
        if (activePlaylistId.value !== null && !playlists.value.some(item => item.id === activePlaylistId.value)) {
            activePlaylistId.value = null;
        }
    } catch (error) {
        playlists.value = [];
        console.error(error);
    } finally {
        playlistLoading.value = false;
    }
}

function togglePlaylist(playlist: MusicPlaylist): void {
    activePlaylistId.value = activePlaylistId.value === playlist.id ? null : playlist.id;
}

async function fetchPlaylistTracks(): Promise<void> {
    if (activePlaylistId.value === null) {
        activePlaylistTracks.value = [];
        return;
    }
    playlistTracksLoading.value = true;
    try {
        const result = await listMusicPlaylistTracksApi(activePlaylistId.value);
        activePlaylistTracks.value = Array.isArray(result) ? result : [];
    } catch (error) {
        activePlaylistTracks.value = [];
        console.error(error);
    } finally {
        playlistTracksLoading.value = false;
    }
}

function openCreatePlaylistModal(): void {
    playlistEditingId.value = null;
    playlistForm.value = {
        playlistName: "",
        description: ""
    };
    playlistModalVisible.value = true;
}

function openEditPlaylistModal(playlist: MusicPlaylist): void {
    playlistEditingId.value = playlist.id;
    playlistForm.value = {
        playlistName: playlist.playlistName,
        description: playlist.description || ""
    };
    playlistModalVisible.value = true;
}

async function submitPlaylist(): Promise<void> {
    const playlistName = playlistForm.value.playlistName.trim();
    if (!playlistName) {
        window.$message?.warning?.("请输入歌单名称");
        return;
    }
    playlistSubmitting.value = true;
    try {
        const payload = {
            playlistName,
            description: playlistForm.value.description.trim()
        };
        if (playlistEditingId.value) {
            await updateMusicPlaylistApi(playlistEditingId.value, payload);
            window.$message?.success?.("歌单已更新");
        } else {
            const created = await createMusicPlaylistApi(payload);
            activePlaylistId.value = created.id;
            window.$message?.success?.("歌单已创建");
        }
        playlistModalVisible.value = false;
        await fetchPlaylists();
        await fetchPlaylistTracks();
    } finally {
        playlistSubmitting.value = false;
    }
}

async function deletePlaylist(playlist: MusicPlaylist): Promise<void> {
    if (!window.confirm(`确定删除歌单「${playlist.playlistName}」？`)) {
        return;
    }
    await deleteMusicPlaylistApi(playlist.id);
    if (activePlaylistId.value === playlist.id) {
        activePlaylistId.value = null;
    }
    await fetchPlaylists();
    await fetchPlaylistTracks();
    window.$message?.success?.("歌单已删除");
}

async function addTrackToPlaylist(trackId: number | null, playlistId: number): Promise<void> {
    if (!trackId) {
        window.$message?.info?.("请先选择歌曲");
        return;
    }
    await addMusicPlaylistTrackApi(playlistId, trackId);
    if (activePlaylistId.value === playlistId) {
        await fetchPlaylistTracks();
    }
    window.$message?.success?.("已加入歌单");
}

async function handleTrackPlaylistSelect(track: MusicTrack, key: string | number): Promise<void> {
    await addTrackToPlaylist(track.id, Number(key));
}

async function removeTrackFromPlaylist(track: MusicTrack): Promise<void> {
    if (activePlaylistId.value === null) {
        return;
    }
    await removeMusicPlaylistTrackApi(activePlaylistId.value, track.id);
    await fetchPlaylistTracks();
    window.$message?.success?.("已从歌单移除");
}

watch(searchQuery, () => {
    if (searchTimer) {
        clearTimeout(searchTimer);
    }
    searchTimer = setTimeout(() => {
        currentPage.value = 1;
        fetchTracks();
    }, 300);
});

watch(currentPage, (page) => {
    pageInput.value = String(page);
});

watch(activePlaylistId, () => {
    fetchPlaylistTracks();
});

function resetSummaryState() {
    activeSummaryTrackId.value = null;
    summaryStatus.value = null;
    summaryContent.value = "";
    summaryRequesting.value = false;
    summaryRequestingTrackId.value = null;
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
    if (summaryCloseTimer) {
        clearTimeout(summaryCloseTimer);
    }
    summaryCloseTimer = setTimeout(() => {
        summaryCloseTimer = null;
        resetSummaryState();
    }, 350);
});

function onFullScreenEsc(e: KeyboardEvent): void {
    if (e.key === "Escape" && fullScreenMode.value) {
        fullScreenMode.value = false;
    }
}

onMounted(async () => {
    await Promise.all([fetchTracks(), fetchAlbums(), fetchPlaylists()]);
    progressTimer = setInterval(() => {
        if (audioPlaying.value) {
            saveProgress();
        }
    }, 10000);
    document.addEventListener("keydown", onFullScreenEsc);
});

onUnmounted(() => {
    if (searchTimer) {
        clearTimeout(searchTimer);
        searchTimer = null;
    }
    if (progressTimer) {
        clearInterval(progressTimer);
        progressTimer = null;
    }
    if (userScrollTimer) {
        clearTimeout(userScrollTimer);
        userScrollTimer = null;
    }
    if (fullScreenUserScrollTimer) {
        clearTimeout(fullScreenUserScrollTimer);
        fullScreenUserScrollTimer = null;
    }
    if (summaryCloseTimer) {
        clearTimeout(summaryCloseTimer);
        summaryCloseTimer = null;
    }
    document.removeEventListener("keydown", onFullScreenEsc);
    setFullScreenScrollLock(false);
    saveProgress();
});
</script>

<template>
    <div class="music-page" :class="{ 'music-page--dark': theme.darkMode }">
        <component :is="pageScrollComponent" :class="pageScrollClass" :trigger="isMobile ? 'none' : undefined">
            <section class="music-shell" :class="{ 'music-shell--cover': hasSelectedTrack && hasCover(selectedTrack) }" :style="coverVeilStyle">
                <header class="music-topbar">
                    <div class="music-topbar-left">

                        <div class="music-meta">
                            <span>{{ totalItems }} 首歌曲</span>
                            <span>{{ playlists.length }} 个歌单</span>
                            <span v-if="hasSelectedTrack">{{ selectedTrack?.title }}</span>
                        </div>
                    </div>

                    <div class="music-topbar-right">
                        <n-input v-model:value="searchQuery" placeholder="搜索歌曲、歌手或专辑" clearable class="music-search" @keyup.enter="handleSearch">
                            <template #prefix>
                                <Icon icon="material-symbols:search-rounded" />
                            </template>
                        </n-input>
                        <n-button type="primary" size="small" @click="handleSearch">搜索</n-button>
                        <n-button size="small" quaternary @click="clearSearch">清空</n-button>
                    </div>
                </header>

                <div class="music-grid">
                    <section class="music-panel library-panel">
                        <div class="music-section-head">
                            <div>
                                <div class="music-section-title">{{ galleryTitle }}</div>
                                <div class="music-section-subtitle">{{ gallerySubtitle }}</div>
                            </div>
                            <n-tag size="small" round>{{ galleryBadgeText }}</n-tag>
                        </div>

                        <n-spin :show="galleryLoading">
                            <n-scrollbar v-if="displayTracks.length > 0" class="music-track-scroll">
                                <div class="music-track-list">
                                    <div v-for="track in displayTracks" :key="track.id" class="music-track-item" :class="{ active: selectedTrackId === track.id }" @mouseenter="handleTrackMouseEnter(track.id)" @mouseleave="clearTrackHover" @click="selectTrack(track)">
                                        <div class="music-track-cover">
                                            <img v-if="hasCover(track)" :src="track.coverUrl || ''" :alt="track.title" @error="markImageError(track.id)" />
                                            <Icon v-else icon="material-symbols:music-note-rounded" :width="20" :height="20" />
                                        </div>
                                        <div class="music-track-info">
                                            <div class="music-track-title">{{ track.title }}</div>
                                            <div class="music-track-subtitle">
                                                {{ track.artistNames || track.subtitle || "未知艺术家" }}
                                                <span> · {{ getTrackAlbumName(track) }}</span>
                                                <span class="music-track-duration"> · {{ formatDuration(track.durationSec) }}</span>
                                            </div>
                                        </div>
                                        <div class="music-track-end">
                                            <div class="music-track-actions">
                                                <n-dropdown v-if="playlists.length > 0" trigger="hover" :options="playlistDropdownOptions" placement="bottom-end" @select="key => handleTrackPlaylistSelect(track, key)">
                                                    <button class="music-action-btn" type="button" title="添加到歌单" @click.stop>
                                                        <Icon icon="material-symbols:playlist-add-rounded" :width="16" :height="16" />
                                                    </button>
                                                </n-dropdown>
                                                <button v-if="activePlaylistId !== null" class="music-action-btn" type="button" title="从当前歌单移除" @click.stop="removeTrackFromPlaylist(track)">
                                                    <Icon icon="material-symbols:remove-rounded" :width="16" :height="16" />
                                                </button>
                                                <n-button v-show="isMobile || hoveredTrackId === track.id" type="primary" circle title="AI 总结" @click.stop="handleMusicSummaryClick(track.id)">
                                                    <Icon icon="mdi:brain-freeze-outline" :width="24" :height="24" />
                                                </n-button>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </n-scrollbar>

                            <n-empty v-else description="暂无音乐资源">
                                <template #extra>
                                    <n-button size="small" @click="fetchTracks">重新加载</n-button>
                                </template>
                            </n-empty>
                        </n-spin>

                        <div v-if="activePlaylistId === null && totalItems > 0" class="music-pagination">
                            <button class="music-pager-btn" type="button" :disabled="!canPrevPage" @click="handlePageChange(currentPage - 1)">
                                <Icon icon="material-symbols:chevron-left-rounded" :width="18" :height="18" />
                            </button>
                            <span class="music-pager-info">
                                <input v-model="pageInput" class="music-pager-input" type="number" min="1" :max="totalPages" @keyup.enter="handlePageInputSubmit" @blur="handlePageInputSubmit" />
                                <span class="music-pager-total">/ {{ totalPages }}</span>
                            </span>
                            <button class="music-pager-btn" type="button" :disabled="!canNextPage" @click="handlePageChange(currentPage + 1)">
                                <Icon icon="material-symbols:chevron-right-rounded" :width="18" :height="18" />
                            </button>
                        </div>
                    </section>

                    <aside class="music-sidebar">
                        <div class="music-panel music-sidebar-panel">
                            <div class="music-side-head">
                                <div>
                                    <div class="music-section-title">歌单</div>
                                    <div class="music-section-subtitle">{{ playlists.length }} 个自建歌单</div>
                                </div>
                                <button class="music-action-btn" type="button" title="新建歌单" @click="openCreatePlaylistModal">
                                    <Icon icon="material-symbols:add-rounded" :width="18" :height="18" />
                                </button>
                            </div>

                            <n-spin :show="playlistLoading">
                                <n-scrollbar v-if="playlists.length > 0" class="music-playlist-scroll">
                                    <div class="music-playlist-list">
                                        <div v-for="playlist in playlists" :key="playlist.id" class="music-playlist-item" :class="{ active: activePlaylistId === playlist.id }" role="button" tabindex="0" @click="togglePlaylist(playlist)" @keydown.enter="togglePlaylist(playlist)">
                                            <div class="music-playlist-text">
                                                <div class="music-playlist-name">{{ playlist.playlistName }}</div>
                                                <div class="music-playlist-desc">{{ playlist.description || "暂无描述" }}</div>
                                            </div>
                                            <div class="music-playlist-actions">
                                                <n-button size="tiny" quaternary circle @click.stop="openEditPlaylistModal(playlist)">
                                                    <Icon icon="material-symbols:edit-outline-rounded" />
                                                </n-button>
                                                <n-button size="tiny" quaternary circle @click.stop="deletePlaylist(playlist)">
                                                    <Icon icon="material-symbols:delete-outline-rounded" />
                                                </n-button>
                                            </div>
                                        </div>
                                    </div>
                                </n-scrollbar>
                                <n-empty v-else size="small" description="暂无歌单" />
                            </n-spin>
                        </div>

                        <div class="music-panel music-sidebar-panel">
                            <div class="music-side-head">
                                <div class="min-w-0">
                                    <div class="music-section-title">歌词</div>
                                    <div class="music-section-subtitle">{{ selectedTrack?.title || "未选择歌曲" }}</div>
                                </div>
                            </div>
                            <n-spin :show="detailLoading">
                                <n-scrollbar v-if="lyricLines.length > 0" class="music-lyric-scroll" @pointerdown="onLyricPointerDown">
                                    <div ref="lyricListRef" class="music-lyric-list">
                                        <div v-for="(line, idx) in lyricLines" :id="'lyric-line-' + idx" :key="idx" class="music-lyric-line" :class="{ 'music-lyric-line--active': idx === activeLyricIndex }" @click="seekToLyric(line)">
                                            {{ line.text }}
                                        </div>
                                    </div>
                                </n-scrollbar>
                                <n-empty v-else-if="!selectedLyric" description="暂无歌词" />
                            </n-spin>
                        </div>
                    </aside>
                </div>

                <div class="music-panel music-player" :class="{ 'music-player--playing': audioPlaying }">
                    <div class="music-player-info">
                        <div class="music-player-cover">
                            <img v-if="hasCover(selectedTrack)" :src="selectedTrack?.coverUrl || ''" :alt="selectedTrack?.title || '音乐封面'" @error="selectedTrack && markImageError(selectedTrack.id)" />
                            <Icon v-else icon="material-symbols:album-rounded" :width="28" :height="28" />
                        </div>
                        <div class="min-w-0">
                            <div class="music-player-title">{{ selectedTrack?.title || "请选择歌曲" }}</div>
                            <div class="music-player-meta">{{ selectedArtistText }} · {{ selectedAlbumText }}</div>
                        </div>
                    </div>

                    <div class="music-player-controls">
                        <button class="music-action-btn" type="button" title="上一首" :disabled="playQueue.length === 0" @click="playPrev">
                            <Icon icon="material-symbols:skip-previous-rounded" :width="20" :height="20" />
                        </button>
                        <n-button circle type="primary" size="large" :disabled="!canPlay || detailLoading || restoringProgress" @click="togglePlay">
                            <Icon :icon="audioPlaying ? 'material-symbols:pause-rounded' : 'material-symbols:play-arrow-rounded'" :width="24" :height="24" />
                        </n-button>
                        <button class="music-action-btn" type="button" title="下一首" :disabled="playQueue.length === 0" @click="playNext">
                            <Icon icon="material-symbols:skip-next-rounded" :width="20" :height="20" />
                        </button>
                        <div class="music-player-progress">
                            <span class="music-time-label">{{ formatDuration(audioCurrent) }}</span>
                            <n-slider :value="audioCurrent" :min="0" :max="audioDuration || selectedTrack?.durationSec || 0" :step="1" :disabled="!audioReady" @update:value="onSeek" />
                            <span class="music-time-label">{{ formatDuration(audioDuration || selectedTrack?.durationSec) }}</span>
                        </div>
                        <button class="music-action-btn music-playmode-btn" type="button" :title="PLAY_MODE_TIPS[playMode]" @click="cyclePlayMode">
                            <Icon :icon="PLAY_MODE_ICONS[playMode]" :width="18" :height="18" />
                        </button>
                    </div>

                    <div class="music-player-detail">
                        <n-spin :show="detailLoading" size="small">
                            <div v-if="selectedFiles.length > 0" class="music-file-list">
                                <n-tag v-for="file in selectedFiles" :key="file.id" size="small" round type="info" class="bg-sky-700/40 text-white">
                                    {{ file.ext.toUpperCase() }}
                                    · {{ formatFileSize(file.fileSize) }}
                                    <span v-if="file.bitrateKbps"> · {{ file.bitrateKbps }}kbps</span>
                                </n-tag>
                            </div>
                            <div v-else class="music-muted-text">暂无文件</div>
                        </n-spin>
                        <button class="music-action-btn" type="button" title="全屏播放" :disabled="!hasSelectedTrack" @click="fullScreenMode = true">
                            <Icon icon="material-symbols:fullscreen-rounded" :width="16" :height="16" />
                        </button>
                    </div>

                    <audio ref="audioRef" :src="audioSource" preload="metadata" @loadedmetadata="onAudioLoaded" @timeupdate="onAudioTimeUpdate" @play="onAudioPlay" @pause="onAudioPause" @ended="onAudioEnded"></audio>
                </div>

                <n-drawer v-model:show="summaryDrawerVisible" :width="summaryDrawerWidth" placement="right" :mask-closable="true" resizable class="music-summary-drawer mc-summary-drawer">
                    <n-drawer-content closable>
                        <template #header>
                            <div class="mc-summary-header">
                                <div class="mc-summary-emblem">
                                    <Icon icon="material-symbols:auto-awesome-outline-rounded" :width="20" :height="20" />
                                </div>
                                <div class="min-w-0">
                                    <div class="mc-summary-title">音乐 AI 总结</div>
                                    <div class="mc-summary-subtitle">智能提炼的创作背景与情感解读</div>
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
        </component>

        <n-modal v-model:show="playlistModalVisible" :mask-closable="false" class="music-modal-wrap">
            <n-card :title="playlistEditingId ? '编辑歌单' : '新建歌单'" class="music-modal" closable @close="playlistModalVisible = false">
                <div class="music-modal-form">
                    <div class="music-modal-field">
                        <div class="music-modal-label">歌单名称</div>
                        <n-input v-model:value="playlistForm.playlistName" maxlength="40" show-count placeholder="请输入歌单名称" />
                    </div>
                    <div class="music-modal-field">
                        <div class="music-modal-label">描述</div>
                        <n-input v-model:value="playlistForm.description" type="textarea" maxlength="160" show-count placeholder="请输入描述" />
                    </div>
                </div>
                <div class="music-modal-actions">
                    <n-button :disabled="playlistSubmitting" @click="playlistModalVisible = false">取消</n-button>
                    <n-button type="primary" :loading="playlistSubmitting" @click="submitPlaylist">保存</n-button>
                </div>
            </n-card>
        </n-modal>

        <Teleport to="body">
            <Transition name="music-fullscreen">
                <div v-if="fullScreenMode" class="music-fullscreen" :class="{ 'music-fullscreen--dark': theme.darkMode }">
                    <div class="music-fullscreen-bg">
                        <img v-if="hasCover(selectedTrack)" :src="selectedTrack?.coverUrl || ''" alt="" />
                    </div>
                    <div class="music-fullscreen-overlay" />

                    <button class="music-fullscreen-close" type="button" title="退出全屏" @click="fullScreenMode = false">
                        <Icon icon="material-symbols:fullscreen-exit-rounded" :width="22" :height="22" />
                    </button>

                    <div class="music-fullscreen-body">
                        <div class="music-fullscreen-cover">
                            <img v-if="hasCover(selectedTrack)" :src="selectedTrack?.coverUrl || ''" :alt="selectedTrack?.title || ''" />
                            <Icon v-else icon="material-symbols:album-rounded" :width="48" :height="48" />
                        </div>

                        <div class="music-fullscreen-info">
                            <div class="music-fullscreen-title">{{ selectedTrack?.title || "未选择歌曲" }}</div>
                            <div class="music-fullscreen-artist">{{ selectedArtistText }} · {{ selectedAlbumText }}</div>
                        </div>

                        <div class="music-fullscreen-lyric">
                            <n-scrollbar v-if="lyricLines.length > 0" class="music-fullscreen-lyric-scroll" @pointerdown="onFullScreenLyricPointerDown">
                                <div ref="fullScreenLyricListRef" class="music-fullscreen-lyric-list">
                                    <div v-for="(line, idx) in lyricLines" :id="'fs-lyric-line-' + idx" :key="idx" class="music-fullscreen-lyric-line" :class="{ 'music-fullscreen-lyric-line--active': idx === activeLyricIndex }" @click="seekToLyric(line)">
                                        {{ line.text }}
                                    </div>
                                </div>
                            </n-scrollbar>
                            <div v-else class="music-fullscreen-lyric-empty">暂无歌词</div>
                        </div>

                        <div class="music-fullscreen-player">
                            <button class="music-action-btn" type="button" title="上一首" :disabled="playQueue.length === 0" @click="playPrev">
                                <Icon icon="material-symbols:skip-previous-rounded" :width="20" :height="20" />
                            </button>
                            <n-button circle type="primary" size="large" :disabled="!canPlay || detailLoading || restoringProgress" @click="togglePlay">
                                <Icon :icon="audioPlaying ? 'material-symbols:pause-rounded' : 'material-symbols:play-arrow-rounded'" :width="28" :height="28" />
                            </n-button>
                            <button class="music-action-btn" type="button" title="下一首" :disabled="playQueue.length === 0" @click="playNext">
                                <Icon icon="material-symbols:skip-next-rounded" :width="20" :height="20" />
                            </button>
                            <div class="music-fullscreen-progress">
                                <span class="music-time-label">{{ formatDuration(audioCurrent) }}</span>
                                <n-slider :value="audioCurrent" :min="0" :max="audioDuration || selectedTrack?.durationSec || 0" :step="1" :disabled="!audioReady" @update:value="onSeek" />
                                <span class="music-time-label">{{ formatDuration(audioDuration || selectedTrack?.durationSec) }}</span>
                            </div>
                            <button class="music-action-btn music-playmode-btn" type="button" :title="PLAY_MODE_TIPS[playMode]" @click="cyclePlayMode">
                                <Icon :icon="PLAY_MODE_ICONS[playMode]" :width="18" :height="18" />
                            </button>
                        </div>
                    </div>
                </div>
            </Transition>
        </Teleport>
    </div>
</template>

<style scoped>
.music-page {
    position: relative;
    isolation: isolate;
    display: flex;
    flex-direction: column;
    height: 100%;
    margin: 0;
    box-sizing: border-box;
    overflow: hidden;
    color: var(--mc-text);
}

.music-page-static {
    display: contents;
}

.music-page-scroll {
    width: 100%;
    height: 100%;
    min-height: 0;
}

.music-page-scroll :deep(.n-scrollbar-container),
.music-page-scroll :deep(.n-scrollbar-content) {
    min-height: 100%;
}

.music-shell {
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

.music-shell::before {
    position: absolute;
    inset: 0;
    z-index: 0;
    content: "";
    pointer-events: none;
    background:
        radial-gradient(circle at 18% 22%, var(--mc-card-bg), transparent 45%),
        linear-gradient(180deg, rgba(6, 10, 20, 0.1), rgba(6, 10, 20, 0.22));
}

.music-shell>* {
    position: relative;
    z-index: 1;
}

.music-shell::after {
    position: absolute;
    inset: -120px;
    z-index: 0;
    content: "";
    pointer-events: none;
    background: var(--cover-veil);
    background-size: cover;
    background-position: center;
    opacity: 0;
    filter: blur(56px) saturate(1.4);
    transition: opacity 0.6s ease;
}

.music-shell--cover::after {
    opacity: 0.7;
}

.music-page--dark .music-shell::after {
    filter: blur(58px) saturate(1.2) brightness(0.78);
}

.music-topbar {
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

.music-topbar-left,
.music-topbar-right {
    display: flex;
    align-items: center;
    gap: 12px;
}

.music-topbar-left {
    flex: 1 1 260px;
    min-width: 0;
}

.music-topbar-right {
    flex: 1 1 480px;
    min-width: 0;
    justify-content: flex-end;
}

.music-search {
    width: min(480px, 100%);
    flex: 1 1 280px;
}

.music-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    color: var(--mc-text-secondary);
    font-size: 12px;
}

.music-grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 360px;
    gap: 12px;
    flex: 1 1 auto;
    min-height: 0;
}

.music-panel {
    box-sizing: border-box;
    border: 1px solid var(--mc-border);
    border-radius: 12px;
    padding: 12px;
    background: var(--mc-panel-bg);
    backdrop-filter: blur(9px);
    box-shadow: var(--mc-highlight);
}

.library-panel {
    display: flex;
    flex-direction: column;
    min-height: 0;
}

.music-sidebar {
    display: grid;
    grid-template-rows: minmax(200px, 0.9fr) minmax(220px, 1.1fr);
    gap: 12px;
    min-height: 0;
}

.music-sidebar-panel {
    display: flex;
    flex-direction: column;
    min-height: 0;
    height: 100%;
}

.music-section-head {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    margin-bottom: 12px;
}

.music-section-title {
    color: var(--mc-text);
    font-size: 15px;
    font-weight: 600;
}

.music-section-subtitle {
    margin-top: 2px;
    color: var(--mc-text-secondary);
    font-size: 12px;
}

.music-side-head {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 12px;
}

.music-track-scroll {
    flex: 1 1 auto;
    min-height: 0;
}

.music-track-list {
    display: grid;
    gap: 8px;
    padding: 6px;
}

.music-track-item {
    position: relative;
    display: grid;
    grid-template-columns: 56px minmax(0, 1fr) auto;
    gap: 10px;
    align-items: center;
    padding: 10px;
    border-radius: 10px;
    border: 1px solid var(--mc-border);
    background: var(--mc-card-bg);
    cursor: pointer;
    transition: background 0.2s ease, transform 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
}

.music-track-item:hover {
    background: var(--mc-card-bg-hover);
    border-color: var(--mc-border-active);
    transform: scale(1.01);
    box-shadow: var(--mc-shadow);
    z-index: 10;
}

.music-track-item.active {
    background: var(--mc-accent-soft);
    border-color: var(--mc-border-active);
}

.music-track-item:active {
    transform: scale(0.998);
}

.music-track-cover {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 56px;
    height: 56px;
    overflow: hidden;
    border-radius: 10px;
    background:
        radial-gradient(circle at 30% 20%, rgba(255, 255, 255, 0.15), transparent 30%),
        linear-gradient(135deg, var(--primary-color-active, rgba(56, 189, 248, 0.8)), rgba(99, 102, 241, 0.6));
    color: #e0f2fe;
    box-shadow: 0 14px 34px var(--mc-shadow);
}

.music-track-cover img {
    width: 100%;
    height: 100%;
    object-fit: cover;
}

.music-track-info {
    min-width: 0;
}

.music-track-title {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--mc-text);
    font-weight: 700;
}

.music-track-subtitle {
    margin-top: 3px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--mc-text-secondary);
    font-size: 12px;
}

.music-track-end {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 4px;
    min-width: 100px;
}

.music-track-duration {
    color: var(--mc-text-muted);
    font-size: 12px;
}

.music-track-actions {
    display: inline-flex;
    align-items: center;
    justify-content: flex-end;
    gap: 4px;
    opacity: 0;
    transition: opacity 0.2s ease;
}

.music-track-item:hover .music-track-actions,
.music-track-item.active .music-track-actions {
    opacity: 1;
}

.music-action-btn {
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

.music-action-btn:hover:not(:disabled) {
    background: var(--mc-accent-soft);
    border-color: var(--mc-border-active);
    color: var(--mc-text);
    transform: scale(1.05);
}

.music-action-btn:active:not(:disabled) {
    transform: scale(0.96);
}

.music-action-btn:disabled {
    cursor: not-allowed;
    opacity: 0.38;
}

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

.music-action-btn--wide {
    width: auto;
    min-width: 64px;
    gap: 4px;
    padding: 0 10px;
    font-size: 12px;
    font-weight: 600;
}

.music-pagination {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    justify-content: flex-start;
    gap: 6px;
    width: fit-content;
    margin-top: auto;
    padding-top: 10px;
}

.music-pager-btn {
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

.music-pager-btn:hover:not(:disabled) {
    background: var(--mc-accent-soft);
    border-color: var(--mc-border-active);
    color: var(--mc-text);
    transform: scale(1.05);
}

.music-pager-btn:active:not(:disabled) {
    transform: scale(0.96);
}

.music-pager-btn:disabled {
    cursor: not-allowed;
    opacity: 0.38;
}

.music-pager-info {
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
    color: #e0f2fe;
    font-size: 12px;
    font-weight: 700;
}

.music-pager-input {
    width: 42px;
    height: 24px;
    border: 1px solid var(--mc-border);
    border-radius: 999px;
    background: var(--mc-card-bg-hover);
    color: #e0f2fe;
    font: inherit;
    font-variant-numeric: tabular-nums;
    outline: none;
    text-align: center;
}

.music-pager-input:focus {
    background: var(--mc-accent-soft);
    border-color: var(--mc-border-active);
}

.music-pager-input::-webkit-outer-spin-button,
.music-pager-input::-webkit-inner-spin-button {
    margin: 0;
    appearance: none;
}

.music-pager-total {
    color: var(--mc-text-secondary);
    font-variant-numeric: tabular-nums;
}

.music-playlist-scroll {
    flex: 1 1 auto;
    min-height: 0;
}

.music-playlist-list {
    display: grid;
    align-content: start;
    gap: 8px;
    padding: 2px;
}

.music-playlist-item {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 8px;
    min-height: 60px;
    padding: 10px;
    border-radius: 10px;
    border: 1px solid var(--mc-border);
    background: var(--mc-card-bg);
    cursor: pointer;
    transition: background 0.2s ease, transform 0.2s ease, border-color 0.2s ease;
}

.music-playlist-item:hover,
.music-playlist-item.active {
    background: var(--mc-card-bg-hover);
    border-color: var(--mc-border-active);
}

.music-playlist-item:active {
    transform: scale(0.998);
}

.music-playlist-text {
    min-width: 0;
}

.music-playlist-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--mc-text);
    font-weight: 700;
}

.music-playlist-desc {
    margin-top: 3px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--mc-text-muted);
    font-size: 12px;
}

.music-playlist-actions {
    display: flex;
    align-items: center;
    gap: 4px;
}

.music-lyric-scroll {
    flex: 1 1 auto;
    min-height: 0;
}

.music-lyric-list {
    padding: 40% 0;
}

.music-lyric-line {
    padding: 6px 8px;
    color: var(--mc-text-muted);
    font-size: 13px;
    line-height: 1.6;
    cursor: pointer;
    transition: color 0.3s ease, font-weight 0.3s ease;
    border-radius: 6px;
}

.music-lyric-line:hover {
    color: var(--mc-text);
    background: var(--mc-accent-soft);
}

.music-lyric-line--active {
    color: var(--mc-accent);
    font-weight: 600;
    font-size: 14px;
}

.music-player {
    z-index: 2;
    display: grid;
    flex: 0 0 auto;
    grid-template-columns: minmax(200px, 280px) minmax(260px, 1fr) minmax(160px, 260px);
    gap: 16px;
    align-items: center;
    overflow: hidden;
    transition: border-color 0.2s ease, box-shadow 0.2s ease;
}

.music-player--playing {
    border-color: rgba(52, 211, 153, 0.3);
    box-shadow: inset 0 1px 0 var(--mc-border), 0 0 24px rgba(52, 211, 153, 0.08);
}

.music-player-info {
    display: grid;
    grid-template-columns: 50px minmax(0, 1fr);
    align-items: center;
    gap: 12px;
    min-width: 0;
}

.music-player-cover {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 50px;
    height: 50px;
    overflow: hidden;
    border-radius: 10px;
    background:
        radial-gradient(circle at 30% 20%, rgba(255, 255, 255, 0.15), transparent 30%),
        linear-gradient(135deg, var(--primary-color-active, rgba(56, 189, 248, 0.8)), rgba(99, 102, 241, 0.6));
    color: #e0f2fe;
    box-shadow: 0 14px 34px var(--mc-shadow);
}

.music-player-cover img {
    width: 100%;
    height: 100%;
    object-fit: cover;
}

.music-player-title {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--mc-text);
    font-weight: 700;
}

.music-player-meta {
    margin-top: 2px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--mc-text-secondary);
    font-size: 12px;
}

.music-player-controls {
    display: flex;
    align-items: center;
    gap: 8px;
}

.music-playmode-btn.active-playmode,
.music-playmode-btn {
    flex-shrink: 0;
}

.music-player-progress {
    flex: 1 1 auto;
    min-width: 0;
    display: grid;
    grid-template-columns: 42px minmax(0, 1fr) 42px;
    align-items: center;
    gap: 8px;
}

.music-time-label {
    color: var(--mc-text-secondary);
    font-size: 12px;
    text-align: center;
    font-variant-numeric: tabular-nums;
}

.music-player-detail {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    min-width: 0;
}

.music-file-list {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 6px;
}

.music-muted-text {
    color: var(--mc-text-muted);
    font-size: 12px;
    text-align: right;
}

.music-modal-field {
    display: flex;
    flex-direction: column;
    gap: 8px;
}

.music-modal-label {
    color: var(--mc-text);
    font-size: 14px;
    font-weight: 500;
}

.music-modal-form {
    display: flex;
    flex-direction: column;
    gap: 16px;
    margin-top: 4px;
}

.music-modal-actions {
    display: flex;
    justify-content: flex-end;
    gap: 12px;
    margin-top: 20px;
}

.music-fullscreen {
    --mc-fs-bg: var(--mc-shell-bg);
    --mc-fs-cover-filter: blur(64px) saturate(1.25) brightness(1.08);
    --mc-fs-overlay: linear-gradient(180deg, rgba(248, 250, 252, 0.62) 0%, rgba(248, 250, 252, 0.82) 56%, rgba(241, 245, 249, 0.94) 100%);
    --mc-fs-control-bg: var(--mc-card-bg);
    --mc-fs-control-bg-hover: var(--mc-card-bg-hover);
    --mc-fs-control-text: var(--mc-text-secondary);
    --mc-fs-control-text-hover: var(--mc-text);
    --mc-fs-cover-shadow: 0 20px 60px rgba(15, 23, 42, 0.16);
    --mc-fs-slider-rail: var(--mc-border-strong);
    --mc-fs-scrollbar-thumb: rgba(100, 116, 139, 0.32);
    position: fixed;
    inset: 0;
    z-index: 1000;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    background: var(--mc-fs-bg);
    color: var(--mc-text);
}

.music-fullscreen--dark,
:global(.dark) .music-fullscreen {
    --mc-fs-cover-filter: blur(64px) saturate(1.6) brightness(0.5);
    --mc-fs-overlay: linear-gradient(180deg, rgba(6, 10, 20, 0.4) 0%, rgba(6, 10, 20, 0.7) 60%, rgba(6, 10, 20, 0.85) 100%);
    --mc-fs-cover-shadow: 0 20px 60px rgba(0, 0, 0, 0.5);
    --mc-fs-slider-rail: rgba(255, 255, 255, 0.16);
    --mc-fs-scrollbar-thumb: rgba(148, 163, 184, 0.4);
}

.music-fullscreen-bg {
    position: absolute;
    inset: -60px;
    z-index: 0;
    overflow: hidden;
}

.music-fullscreen-bg img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    filter: var(--mc-fs-cover-filter);
    transform: scale(1.2);
}

.music-fullscreen-overlay {
    position: absolute;
    inset: 0;
    z-index: 1;
    background: var(--mc-fs-overlay);
}

.music-fullscreen-close {
    position: absolute;
    top: 20px;
    right: 20px;
    z-index: 10;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    border: 1px solid var(--mc-border);
    border-radius: 999px;
    background: var(--mc-fs-control-bg);
    color: var(--mc-fs-control-text);
    cursor: pointer;
    backdrop-filter: blur(9px);
    transition: background 0.2s ease, color 0.2s ease, border-color 0.2s ease;
}

.music-fullscreen-close:hover {
    background: var(--mc-fs-control-bg-hover);
    border-color: var(--mc-border-active);
    color: var(--mc-fs-control-text-hover);
}

.music-fullscreen-body {
    position: relative;
    z-index: 2;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    flex: 1 1 auto;
    gap: 24px;
    padding: 60px 40px 40px;
    min-height: 0;
}

.music-fullscreen-cover {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 180px;
    height: 180px;
    overflow: hidden;
    border-radius: 16px;
    flex-shrink: 0;
    background: linear-gradient(135deg, var(--mc-border-active), rgba(99, 102, 241, 0.5));
    box-shadow: var(--mc-fs-cover-shadow);
    color: var(--mc-accent);
}

.music-fullscreen-cover img {
    width: 100%;
    height: 100%;
    object-fit: cover;
}

.music-fullscreen-info {
    text-align: center;
    flex-shrink: 0;
}

.music-fullscreen-title {
    font-size: 22px;
    font-weight: 700;
    color: var(--mc-text);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 480px;
}

.music-fullscreen-artist {
    margin-top: 4px;
    font-size: 14px;
    color: var(--mc-text-secondary);
}

.music-fullscreen-lyric {
    flex: 1 1 auto;
    width: 100%;
    max-width: 600px;
    min-height: 0;
    overflow: hidden;
}

.music-fullscreen-lyric-scroll {
    height: 100%;
}

.music-fullscreen-lyric-list {
    padding: 30% 0;
}

.music-fullscreen-lyric-line {
    padding: 8px 12px;
    color: var(--mc-text-muted);
    font-size: 15px;
    line-height: 1.7;
    cursor: pointer;
    text-align: center;
    transition: color 0.3s ease, font-weight 0.3s ease, font-size 0.3s ease;
    border-radius: 8px;
}

.music-fullscreen-lyric-line:hover {
    color: var(--mc-text);
    background: var(--mc-accent-soft);
}

.music-fullscreen-lyric-line--active {
    color: var(--mc-accent);
    font-weight: 600;
    font-size: 17px;
}

.music-fullscreen-lyric-empty {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 100%;
    color: var(--mc-text-muted);
    font-size: 14px;
}

.music-fullscreen-player {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    max-width: 600px;
    flex-shrink: 0;
    padding-bottom: 8px;
}

.music-fullscreen-progress {
    display: grid;
    grid-template-columns: 48px minmax(0, 1fr) 48px;
    align-items: center;
    gap: 10px;
    flex: 1 1 auto;
}

.music-fullscreen-enter-active,
.music-fullscreen-leave-active {
    transition: opacity 0.35s ease;
}

.music-fullscreen-enter-from,
.music-fullscreen-leave-to {
    opacity: 0;
}

@media (max-width: 1180px) {
    .music-page {
        height: 100%;
        min-height: 0;
        overflow: hidden;
        padding: 0px;
    }

    .music-page-scroll {
        height: 100%;
        min-height: 0;
    }

    .music-shell {
        flex: 0 0 auto;
        min-height: 100%;
        overflow: hidden;
        padding: 12px;
    }

    .music-topbar {
        flex-direction: column;
        align-items: stretch;
        flex: 0 0 auto;
    }

    .music-topbar-left {
        flex: 0 0 auto;
        flex-direction: row;
        flex-wrap: wrap;
        align-items: center;
    }

    .music-topbar-right {
        flex: 0 0 auto;
        flex-direction: row;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
    }

    .music-search {
        flex: 1 1 0;
        width: auto;
        min-width: 120px;
    }

    .music-grid {
        grid-template-columns: 1fr;
        flex: 0 0 auto;
        min-height: 0;
        height: auto;
    }

    .music-sidebar {
        grid-template-rows: auto auto;
        height: auto;
    }

    .music-track-scroll {
        max-height: 380px;
    }

    .music-playlist-scroll {
        max-height: 220px;
    }

    .music-lyric-scroll {
        max-height: 280px;
    }

    .music-player {
        grid-template-columns: 1fr;
        flex: 0 0 auto;
    }

    .music-player-info {
        grid-template-columns: 48px minmax(0, 1fr);
    }

    .music-player-controls {
        justify-content: center;
        flex-wrap: wrap;
    }

    .music-player-detail {
        flex-wrap: wrap;
    }

    .music-file-list {
        justify-content: flex-start;
    }
}

@media (max-width: 1180px) {
    .music-shell {
        padding: 10px;
        gap: 10px;
    }

    .music-topbar {
        padding: 10px;
        gap: 8px;
    }

    .music-topbar-left {
        gap: 6px;
    }

    .music-topbar-right {
        gap: 6px;
    }

    .music-section-head {
        align-items: flex-start;
        flex-direction: column;
        margin-bottom: 8px;
    }

    .music-track-item {
        grid-template-columns: 56px minmax(0, 1fr) auto;
        min-height: 78px;
        gap: 10px;
        padding: 10px;
    }

    .music-track-end {
        grid-column: auto;
        align-self: stretch;
        justify-content: space-between;
        min-width: 48px;
    }

    .music-track-actions {
        opacity: 1;
    }

    .music-track-duration {
        font-size: 12px;
        line-height: 1;
        white-space: nowrap;
    }

    .library-panel {
        height: 430px;
    }

    .music-sidebar-panel:first-child {
        height: 260px;
    }

    .music-sidebar-panel:last-child {
        height: 300px;
    }

    .music-track-scroll {
        height: 100%;
        max-height: none;
    }

    .music-playlist-scroll {
        height: 100%;
        max-height: none;
    }

    .music-lyric-scroll {
        height: 100%;
        max-height: none;
    }

    .music-player {
        padding: 10px;
    }

    .music-player-controls {
        justify-content: center;
        flex-wrap: wrap;
        gap: 10px;
    }

    .music-player-progress {
        order: 2;
        flex: 0 0 100%;
        width: 100%;
    }

    .music-player-controls>.music-action-btn,
    .music-player-controls>.n-button {
        order: 1;
    }

    .music-player-cover {
        width: 40px;
        height: 40px;
    }

    .music-fullscreen-body {
        padding: 56px 18px 28px;
    }

    .music-fullscreen-player {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 12px;
        width: 100%;
        max-width: 100%;
    }

    .music-fullscreen-progress {
        order: 2;
        flex: 0 0 100%;
        width: 100%;
    }

    .music-fullscreen-player>.music-action-btn,
    .music-fullscreen-player>.n-button {
        order: 1;
    }
}

@media (prefers-reduced-motion: reduce) {

    .music-track-item,
    .music-playlist-item,
    .music-action-btn,
    .music-pager-btn,
    .music-player {
        transition: none;
    }
}
</style>

<style>
.music-page .n-input,
.music-page .n-input .n-input-wrapper {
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

.music-page .n-input .n-input__input-el {
    color: var(--mc-text);
}

.music-page .n-button {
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

.music-page .n-button--primary-type {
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

.music-page .n-button:hover:not(.n-button--disabled) {
    transform: translateY(-1px);
}

.music-page .n-button:active:not(.n-button--disabled) {
    transform: translateY(0) scale(0.98);
}

.music-page .n-button--circle {
    --n-border-radius: 999px !important;
}

.music-summary-drawer .n-drawer-content {
    --n-color: var(--mc-panel-bg-solid) !important;
    --n-border-color: var(--mc-border) !important;
    --n-text-color: var(--mc-text) !important;
    --n-title-text-color: var(--mc-text) !important;
    backdrop-filter: blur(20px) saturate(1.3);
    box-shadow: var(--mc-shadow-strong);
}

.music-summary-drawer .n-drawer-header {
    padding: 16px 18px !important;
}

.music-summary-drawer .n-drawer-header__main {
    width: 100%;
}

.music-summary-drawer .n-drawer-body-content-wrapper {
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

.music-page .n-spin-container,
.music-page .n-spin-content {
    min-height: 0;
}

.music-page .library-panel>.n-spin-container,
.music-page .library-panel>.n-spin-container>.n-spin-content {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-height: 0;
}

.music-page .music-sidebar-panel>.n-spin-container,
.music-page .music-sidebar-panel>.n-spin-container>.n-spin-content {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-height: 0;
    max-height: 100%;
    overflow: hidden;
}

.music-page .music-track-scroll .n-scrollbar-rail--vertical {
    right: -1px !important;
}

.music-fullscreen-scroll-lock {
    overflow: hidden !important;
}

.music-page .n-slider-rail {
    background-color: var(--mc-border-strong) !important;
}

.music-page .n-slider-fill {
    background: linear-gradient(90deg, var(--mc-accent), #34d399) !important;
}

.music-page .n-slider-handle {
    border-color: #e0f2fe !important;
    box-shadow: 0 0 12px rgba(56, 189, 248, 0.4) !important;
}

.music-page .n-empty {
    color: var(--mc-text-secondary);
}

.music-page .n-tag {
    cursor: pointer;
    transition: filter 0.2s ease, transform 0.2s ease;
}

.music-page .n-tag:hover {
    transform: scale(1.03);
    filter: brightness(1.08) saturate(1.03);
}

.music-page .n-tag:active {
    transform: scale(0.99);
    filter: brightness(0.96);
}

.music-modal-wrap .n-modal-mask {
    background-color: rgba(0, 0, 0, 0.55) !important;
}

.music-modal {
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

.music-modal::before {
    content: "";
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background: radial-gradient(circle at 30% 10%, var(--mc-accent-soft), transparent 50%);
    pointer-events: none;
}

.music-modal .n-input,
.music-modal .n-input .n-input-wrapper {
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

.music-modal .n-input .n-input__input-el,
.music-modal .n-input .n-input__textarea-el {
    color: var(--mc-text);
}

.music-modal .n-input-wrapper {
    background: var(--mc-card-bg);
}

.music-modal .n-button {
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

.music-modal .n-button--primary-type {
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

.music-modal .n-button:hover:not(.n-button--disabled) {
    transform: translateY(-1px);
}

.music-modal .n-button:active:not(.n-button--disabled) {
    transform: translateY(0) scale(0.98);
}

.music-modal .n-card-header {
    border-bottom: 1px solid var(--mc-border) !important;
    padding-bottom: 14px !important;
}

.music-fullscreen .n-slider-rail {
    background-color: var(--mc-fs-slider-rail) !important;
}

.music-fullscreen .n-slider-fill {
    background: linear-gradient(90deg, var(--mc-accent), #34d399) !important;
}

.music-fullscreen .n-slider-handle {
    border-color: var(--mc-text) !important;
    box-shadow: 0 0 12px rgba(56, 189, 248, 0.4) !important;
}

.music-fullscreen .n-button {
    --n-text-color: var(--mc-fs-control-text) !important;
    --n-text-color-hover: var(--mc-fs-control-text-hover) !important;
    --n-border: 1px solid var(--mc-border) !important;
    --n-border-hover: 1px solid var(--mc-border-active) !important;
    --n-color: var(--mc-fs-control-bg) !important;
    --n-color-hover: var(--mc-fs-control-bg-hover) !important;
    --n-color-pressed: var(--mc-fs-control-bg-hover) !important;
}

</style>
