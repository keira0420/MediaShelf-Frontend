<script lang="ts" setup>
import { computed, onMounted, ref } from "vue";
import { NCheckboxGroup, NScrollbar } from "naive-ui";
import { listBookTypeApi, listConfigApi, resetDatabaseApi, updateConfig } from "@/apis/bookAdmin";
import {
    listMovieConfigApi,
    listMovieTypeApi,
    refreshMovieDatabaseApi,
    syncAllDoubanMovieApi,
    syncDoubanMovieApi,
    updateMovieConfigApi
} from "@/apis/movieAdmin";
import {
    listSeriesConfigApi,
    listSeriesTypeApi,
    refreshSeriesDatabaseApi,
    updateSeriesConfigApi
} from "@/apis/seriesAdmin";
import {
    listMusicConfigApi,
    listMusicTypeApi,
    refreshMusicDatabaseApi,
    syncAllQqMusicApi,
    syncQqMusicApi,
    updateMusicConfigApi
} from "@/apis/musicAdmin";
import {
    listPictureConfigApi,
    listPictureTypeApi,
    refreshPictureDatabaseApi,
    updatePictureConfigApi
} from "@/apis/pictureAdmin";

interface BookConfigPayload {
    bookBaseLocate: string;
    bookPattern: string;
    bookType: string;
}

interface MovieConfigPayload {
    movieBaseLocate: string;
    moviePathMode: string;
    moviePathPattern: string;
    movieFileType: string;
    moviePattern: string;
    doubanCookie: string;
}

interface SeriesConfigPayload {
    seriesBaseLocate: string;
    seriesPathPattern: string;
    seriesSeasonPattern: string;
    seriesEpisodePattern: string;
    seriesFileType: string;
    doubanCookie: string;
}

interface MusicConfigPayload {
    musicBaseLocate: string;
    musicPattern: string;
    musicFileType: string;
    qqMusicCookie: string;
}

interface PictureConfigPayload {
    pictureBaseLocate: string;
    pictureFileType: string;
}

const fieldLabelMap: Record<keyof BookConfigPayload, string> = {
    bookBaseLocate: "书籍本地存储基本位置",
    bookPattern: "书籍本地存储路径格式",
    bookType: "书籍类型"
};
const movieFieldLabelMap: Record<keyof MovieConfigPayload, string> = {
    movieBaseLocate: "电影本地存储基本位置",
    moviePathMode: "电影路径模式",
    moviePathPattern: "电影路径正则",
    movieFileType: "电影文件类型",
    moviePattern: "电影命名格式",
    doubanCookie: "豆瓣Cookie"
};
const seriesFieldLabelMap: Record<keyof SeriesConfigPayload, string> = {
    seriesBaseLocate: "剧集本地存储基本位置",
    seriesPathPattern: "剧集路径正则",
    seriesSeasonPattern: "剧集季命名格式",
    seriesEpisodePattern: "剧集单集命名格式",
    seriesFileType: "剧集文件类型",
    doubanCookie: "豆瓣Cookie"
};
const musicFieldLabelMap: Record<keyof MusicConfigPayload, string> = {
    musicBaseLocate: "音乐本地存储基本位置",
    musicPattern: "音乐命名格式",
    musicFileType: "音乐文件类型",
    qqMusicCookie: "QQ音乐Cookie"
};
const pictureFieldLabelMap: Record<keyof PictureConfigPayload, string> = {
    pictureBaseLocate: "图片本地存储基本位置",
    pictureFileType: "图片文件类型"
};

const loading = ref(false);
const submitting = ref(false);
const refreshing = ref(false);
const editEnabled = ref(false);
const showRefreshModal = ref(false);
const changedFieldLabels = ref<string[]>([]);
const movieLoading = ref(false);
const movieSubmitting = ref(false);
const movieEditEnabled = ref(false);
const movieRefreshing = ref(false);
const showMovieRefreshModal = ref(false);
const changedMovieFieldLabels = ref<string[]>([]);
const movieSyncing = ref(false);
const movieSingleSyncing = ref(false);
const showMovieSyncModal = ref(false);
const seriesLoading = ref(false);
const seriesSubmitting = ref(false);
const seriesEditEnabled = ref(false);
const seriesRefreshing = ref(false);
const showSeriesRefreshModal = ref(false);
const changedSeriesFieldLabels = ref<string[]>([]);
const musicLoading = ref(false);
const musicSubmitting = ref(false);
const musicEditEnabled = ref(false);
const musicRefreshing = ref(false);
const showMusicRefreshModal = ref(false);
const changedMusicFieldLabels = ref<string[]>([]);
const musicSyncing = ref(false);
const musicSingleSyncing = ref(false);
const showMusicSyncModal = ref(false);
const pictureLoading = ref(false);
const pictureSubmitting = ref(false);
const pictureEditEnabled = ref(false);
const pictureRefreshing = ref(false);
const showPictureRefreshModal = ref(false);
const changedPictureFieldLabels = ref<string[]>([]);

const bookBaseLocate = ref("");
const bookPattern = ref("");
const bookTypeOptions = ref<string[]>([]);
const bookTypeValues = ref<string[]>([]);
const movieBaseLocate = ref("");
const moviePathMode = ref("");
const moviePathPattern = ref("");
const movieTypeOptions = ref<string[]>([]);
const movieFileTypeValues = ref<string[]>([]);
const moviePattern = ref("");
const movieIdToSync = ref("");
const doubanCookie = ref("");
const seriesBaseLocate = ref("");
const seriesPathPattern = ref("");
const seriesSeasonPattern = ref("");
const seriesEpisodePattern = ref("");
const seriesTypeOptions = ref<string[]>([]);
const seriesFileTypeValues = ref<string[]>([]);
const seriesDoubanCookie = ref("");
const musicBaseLocate = ref("");
const musicPattern = ref("");
const musicTypeOptions = ref<string[]>([]);
const musicFileTypeValues = ref<string[]>([]);
const qqMusicCookie = ref("");
const trackIdToSync = ref("");
const pictureBaseLocate = ref("");
const pictureTypeOptions = ref<string[]>([]);
const pictureFileTypeValues = ref<string[]>([]);

const originConfig = ref<BookConfigPayload>({
    bookBaseLocate: "",
    bookPattern: "",
    bookType: ""
});
const originMovieConfig = ref<MovieConfigPayload>({
    movieBaseLocate: "",
    moviePathMode: "",
    moviePathPattern: "",
    movieFileType: "",
    moviePattern: "",
    doubanCookie: ""
});
const originSeriesConfig = ref<SeriesConfigPayload>({
    seriesBaseLocate: "",
    seriesPathPattern: "",
    seriesSeasonPattern: "",
    seriesEpisodePattern: "",
    seriesFileType: "",
    doubanCookie: ""
});
const originMusicConfig = ref<MusicConfigPayload>({
    musicBaseLocate: "",
    musicPattern: "",
    musicFileType: "",
    qqMusicCookie: ""
});
const originPictureConfig = ref<PictureConfigPayload>({
    pictureBaseLocate: "",
    pictureFileType: ""
});

function parseBookType(value: string): string[] {
    if (!value) {
        return [];
    }

    const optionMap = new Map(
        bookTypeOptions.value.map((option) => [option.toLowerCase(), option])
    );
    const selected: string[] = [];
    const selectedSet = new Set<string>();

    value.split("|").forEach((item) => {
        const trimmed = item.trim();
        if (!trimmed) {
            return;
        }
        const matched = optionMap.get(trimmed.toLowerCase());
        if (!matched || selectedSet.has(matched)) {
            return;
        }
        selectedSet.add(matched);
        selected.push(matched);
    });

    return selected;
}

function serializeBookType(values: string[]): string {
    const selectedSet = new Set(values);
    return bookTypeOptions.value.filter((item) => selectedSet.has(item)).join(" | ");
}

function setFormByConfig(config: BookConfigPayload) {
    bookBaseLocate.value = config.bookBaseLocate;
    bookPattern.value = config.bookPattern;
    bookTypeValues.value = parseBookType(config.bookType);
}

function parseMovieFileType(value: string): string[] {
    if (!value) {
        return [];
    }

    const optionMap = new Map(
        movieTypeOptions.value.map((option) => [option.toLowerCase(), option])
    );
    const selected: string[] = [];
    const selectedSet = new Set<string>();

    value.split("|").forEach((item) => {
        const trimmed = item.trim();
        if (!trimmed) {
            return;
        }
        const matched = optionMap.get(trimmed.toLowerCase());
        if (!matched || selectedSet.has(matched)) {
            return;
        }
        selectedSet.add(matched);
        selected.push(matched);
    });

    return selected;
}

function serializeMovieFileType(values: string[]): string {
    const selectedSet = new Set(values);
    return movieTypeOptions.value.filter((item) => selectedSet.has(item)).join(" | ");
}

function setMovieFormByConfig(config: MovieConfigPayload) {
    movieBaseLocate.value = config.movieBaseLocate;
    moviePathMode.value = config.moviePathMode;
    moviePathPattern.value = config.moviePathPattern;
    movieFileTypeValues.value = parseMovieFileType(config.movieFileType);
    moviePattern.value = config.moviePattern;
    doubanCookie.value = config.doubanCookie;
}

function parseSeriesFileType(value: string): string[] {
    if (!value) {
        return [];
    }

    const optionMap = new Map(
        seriesTypeOptions.value.map((option) => [option.toLowerCase(), option])
    );
    const selected: string[] = [];
    const selectedSet = new Set<string>();

    value.split("|").forEach((item) => {
        const trimmed = item.trim();
        if (!trimmed) {
            return;
        }
        const matched = optionMap.get(trimmed.toLowerCase());
        if (!matched || selectedSet.has(matched)) {
            return;
        }
        selectedSet.add(matched);
        selected.push(matched);
    });

    return selected;
}

function serializeSeriesFileType(values: string[]): string {
    const selectedSet = new Set(values);
    return seriesTypeOptions.value.filter((item) => selectedSet.has(item)).join(" | ");
}

function setSeriesFormByConfig(config: SeriesConfigPayload) {
    seriesBaseLocate.value = config.seriesBaseLocate;
    seriesPathPattern.value = config.seriesPathPattern;
    seriesSeasonPattern.value = config.seriesSeasonPattern;
    seriesEpisodePattern.value = config.seriesEpisodePattern;
    seriesFileTypeValues.value = parseSeriesFileType(config.seriesFileType);
    seriesDoubanCookie.value = config.doubanCookie;
}

function parseMusicFileType(value: string): string[] {
    if (!value) {
        return [];
    }

    const optionMap = new Map(
        musicTypeOptions.value.map((option) => [option.toLowerCase(), option])
    );
    const selected: string[] = [];
    const selectedSet = new Set<string>();

    value.split("|").forEach((item) => {
        const trimmed = item.trim();
        if (!trimmed) {
            return;
        }
        const matched = optionMap.get(trimmed.toLowerCase());
        if (!matched || selectedSet.has(matched)) {
            return;
        }
        selectedSet.add(matched);
        selected.push(matched);
    });

    return selected;
}

function serializeMusicFileType(values: string[]): string {
    const selectedSet = new Set(values);
    return musicTypeOptions.value.filter((item) => selectedSet.has(item)).join(" | ");
}

function setMusicFormByConfig(config: MusicConfigPayload) {
    musicBaseLocate.value = config.musicBaseLocate;
    musicPattern.value = config.musicPattern;
    musicFileTypeValues.value = parseMusicFileType(config.musicFileType);
    qqMusicCookie.value = config.qqMusicCookie;
}

function parsePictureFileType(value: string): string[] {
    if (!value) {
        return [];
    }

    const optionMap = new Map(
        pictureTypeOptions.value.map((option) => [option.toLowerCase(), option])
    );
    const selected: string[] = [];
    const selectedSet = new Set<string>();

    value.split("|").forEach((item) => {
        const trimmed = item.trim();
        if (!trimmed) {
            return;
        }
        const matched = optionMap.get(trimmed.toLowerCase());
        if (!matched || selectedSet.has(matched)) {
            return;
        }
        selectedSet.add(matched);
        selected.push(matched);
    });

    return selected;
}

function serializePictureFileType(values: string[]): string {
    const selectedSet = new Set(values);
    return pictureTypeOptions.value.filter((item) => selectedSet.has(item)).join(" | ");
}

function setPictureFormByConfig(config: PictureConfigPayload) {
    pictureBaseLocate.value = config.pictureBaseLocate;
    pictureFileTypeValues.value = parsePictureFileType(config.pictureFileType);
}

async function loadBookTypeOptions() {
    const res = await listBookTypeApi();
    if (!Array.isArray(res)) {
        bookTypeOptions.value = [];
        return;
    }

    const uniqueOptions: string[] = [];
    const seen = new Set<string>();
    res.forEach((item) => {
        const option = String(item ?? "").trim();
        const optionKey = option.toLowerCase();
        if (!option || seen.has(optionKey)) {
            return;
        }
        seen.add(optionKey);
        uniqueOptions.push(option);
    });
    bookTypeOptions.value = uniqueOptions;
}

async function loadMovieTypeOptions() {
    const res = await listMovieTypeApi();
    if (!Array.isArray(res)) {
        movieTypeOptions.value = [];
        return;
    }

    const uniqueOptions: string[] = [];
    const seen = new Set<string>();
    res.forEach((item) => {
        const option = String(item ?? "").trim();
        const optionKey = option.toLowerCase();
        if (!option || seen.has(optionKey)) {
            return;
        }
        seen.add(optionKey);
        uniqueOptions.push(option);
    });
    movieTypeOptions.value = uniqueOptions;
}

async function loadSeriesTypeOptions() {
    const res = await listSeriesTypeApi();
    if (!Array.isArray(res)) {
        seriesTypeOptions.value = [];
        return;
    }

    const uniqueOptions: string[] = [];
    const seen = new Set<string>();
    res.forEach((item) => {
        const option = String(item ?? "").trim();
        const optionKey = option.toLowerCase();
        if (!option || seen.has(optionKey)) {
            return;
        }
        seen.add(optionKey);
        uniqueOptions.push(option);
    });
    seriesTypeOptions.value = uniqueOptions;
}

async function loadMusicTypeOptions() {
    const res = await listMusicTypeApi();
    if (!Array.isArray(res)) {
        musicTypeOptions.value = [];
        return;
    }

    const uniqueOptions: string[] = [];
    const seen = new Set<string>();
    res.forEach((item) => {
        const configValue = item?.configValue ?? item;
        const option = String(configValue ?? "").trim();
        const optionKey = option.toLowerCase();
        if (!option || seen.has(optionKey)) {
            return;
        }
        seen.add(optionKey);
        uniqueOptions.push(option);
    });
    musicTypeOptions.value = uniqueOptions;
}

async function loadConfig() {
    loading.value = true;
    try {
        await loadBookTypeOptions();
        const res = await listConfigApi();
        const currentConfig: BookConfigPayload = {
            bookBaseLocate: String(res?.bookBaseLocate ?? ""),
            bookPattern: String(res?.bookPattern ?? ""),
            bookType: String(res?.bookType ?? "")
        };

        originConfig.value = {
            ...currentConfig,
            bookType: serializeBookType(parseBookType(currentConfig.bookType))
        };
        setFormByConfig(originConfig.value);
    } finally {
        loading.value = false;
    }
}

async function loadMovieConfig() {
    movieLoading.value = true;
    try {
        await loadMovieTypeOptions();
        const res = await listMovieConfigApi();
        const currentConfig: MovieConfigPayload = {
            movieBaseLocate: String(res?.movieBaseLocate ?? ""),
            moviePathMode: String(res?.moviePathMode ?? ""),
            moviePathPattern: String(res?.moviePathPattern ?? ""),
            movieFileType: String(res?.movieFileType ?? ""),
            moviePattern: String(res?.moviePattern ?? ""),
            doubanCookie: String(res?.doubanCookie ?? "")
        };

        originMovieConfig.value = {
            ...currentConfig,
            movieFileType: serializeMovieFileType(parseMovieFileType(currentConfig.movieFileType))
        };
        setMovieFormByConfig(originMovieConfig.value);
    } finally {
        movieLoading.value = false;
    }
}

async function loadSeriesConfig() {
    seriesLoading.value = true;
    try {
        await loadSeriesTypeOptions();
        const res = await listSeriesConfigApi();
        const currentConfig: SeriesConfigPayload = {
            seriesBaseLocate: String(res?.seriesBaseLocate ?? ""),
            seriesPathPattern: String(res?.seriesPathPattern ?? ""),
            seriesSeasonPattern: String(res?.seriesSeasonPattern ?? ""),
            seriesEpisodePattern: String(res?.seriesEpisodePattern ?? ""),
            seriesFileType: String(res?.seriesFileType ?? ""),
            doubanCookie: String(res?.doubanCookie ?? "")
        };

        originSeriesConfig.value = {
            ...currentConfig,
            seriesFileType: serializeSeriesFileType(parseSeriesFileType(currentConfig.seriesFileType))
        };
        setSeriesFormByConfig(originSeriesConfig.value);
    } finally {
        seriesLoading.value = false;
    }
}

async function loadMusicConfig() {
    musicLoading.value = true;
    try {
        await loadMusicTypeOptions();
        const res = await listMusicConfigApi();
        const currentConfig: MusicConfigPayload = {
            musicBaseLocate: String(res?.musicBaseLocate ?? ""),
            musicPattern: String(res?.musicPattern ?? ""),
            musicFileType: String(res?.musicFileType ?? ""),
            qqMusicCookie: String(res?.qqMusicCookie ?? "")
        };

        originMusicConfig.value = {
            ...currentConfig,
            musicFileType: serializeMusicFileType(parseMusicFileType(currentConfig.musicFileType))
        };
        setMusicFormByConfig(originMusicConfig.value);
    } finally {
        musicLoading.value = false;
    }
}

async function loadPictureTypeOptions() {
    const res = await listPictureTypeApi();
    if (!Array.isArray(res)) {
        pictureTypeOptions.value = [];
        return;
    }

    const uniqueOptions: string[] = [];
    const seen = new Set<string>();
    res.forEach((item) => {
        const configValue = item?.configValue ?? item;
        const option = String(configValue ?? "").trim();
        const optionKey = option.toLowerCase();
        if (!option || seen.has(optionKey)) {
            return;
        }
        seen.add(optionKey);
        uniqueOptions.push(option);
    });
    pictureTypeOptions.value = uniqueOptions;
}

async function loadPictureConfig() {
    pictureLoading.value = true;
    try {
        await loadPictureTypeOptions();
        const res = await listPictureConfigApi();
        const currentConfig: PictureConfigPayload = {
            pictureBaseLocate: String(res?.pictureBaseLocate ?? ""),
            pictureFileType: String(res?.pictureFileType ?? "")
        };

        originPictureConfig.value = {
            ...currentConfig,
            pictureFileType: serializePictureFileType(parsePictureFileType(currentConfig.pictureFileType))
        };
        setPictureFormByConfig(originPictureConfig.value);
    } finally {
        pictureLoading.value = false;
    }
}

onMounted(() => {
    loadConfig();
    loadMovieConfig();
    loadSeriesConfig();
    loadMusicConfig();
    loadPictureConfig();
});

const currentBookType = computed(() => serializeBookType(bookTypeValues.value));
const currentMovieFileType = computed(() => serializeMovieFileType(movieFileTypeValues.value));
const currentSeriesFileType = computed(() => serializeSeriesFileType(seriesFileTypeValues.value));
const currentMusicFileType = computed(() => serializeMusicFileType(musicFileTypeValues.value));
const currentPictureFileType = computed(() => serializePictureFileType(pictureFileTypeValues.value));

const changedFields = computed<(keyof BookConfigPayload)[]>(() => {
    const fields: (keyof BookConfigPayload)[] = [];
    if (bookBaseLocate.value !== originConfig.value.bookBaseLocate) {
        fields.push("bookBaseLocate");
    }
    if (bookPattern.value !== originConfig.value.bookPattern) {
        fields.push("bookPattern");
    }
    if (currentBookType.value !== originConfig.value.bookType) {
        fields.push("bookType");
    }
    return fields;
});

const hasChanges = computed(() => changedFields.value.length > 0);
const movieChangedFields = computed<(keyof MovieConfigPayload)[]>(() => {
    const fields: (keyof MovieConfigPayload)[] = [];
    if (movieBaseLocate.value !== originMovieConfig.value.movieBaseLocate) {
        fields.push("movieBaseLocate");
    }
    if (moviePathMode.value !== originMovieConfig.value.moviePathMode) {
        fields.push("moviePathMode");
    }
    if (moviePathPattern.value !== originMovieConfig.value.moviePathPattern) {
        fields.push("moviePathPattern");
    }
    if (currentMovieFileType.value !== originMovieConfig.value.movieFileType) {
        fields.push("movieFileType");
    }
    if (moviePattern.value !== originMovieConfig.value.moviePattern) {
        fields.push("moviePattern");
    }
    if (doubanCookie.value !== originMovieConfig.value.doubanCookie) {
        fields.push("doubanCookie");
    }
    return fields;
});
const hasMovieChanges = computed(() => movieChangedFields.value.length > 0);

const seriesChangedFields = computed<(keyof SeriesConfigPayload)[]>(() => {
    const fields: (keyof SeriesConfigPayload)[] = [];
    if (seriesBaseLocate.value !== originSeriesConfig.value.seriesBaseLocate) {
        fields.push("seriesBaseLocate");
    }
    if (seriesPathPattern.value !== originSeriesConfig.value.seriesPathPattern) {
        fields.push("seriesPathPattern");
    }
    if (seriesSeasonPattern.value !== originSeriesConfig.value.seriesSeasonPattern) {
        fields.push("seriesSeasonPattern");
    }
    if (seriesEpisodePattern.value !== originSeriesConfig.value.seriesEpisodePattern) {
        fields.push("seriesEpisodePattern");
    }
    if (currentSeriesFileType.value !== originSeriesConfig.value.seriesFileType) {
        fields.push("seriesFileType");
    }
    if (seriesDoubanCookie.value !== originSeriesConfig.value.doubanCookie) {
        fields.push("doubanCookie");
    }
    return fields;
});
const hasSeriesChanges = computed(() => seriesChangedFields.value.length > 0);

const musicChangedFields = computed<(keyof MusicConfigPayload)[]>(() => {
    const fields: (keyof MusicConfigPayload)[] = [];
    if (musicBaseLocate.value !== originMusicConfig.value.musicBaseLocate) {
        fields.push("musicBaseLocate");
    }
    if (musicPattern.value !== originMusicConfig.value.musicPattern) {
        fields.push("musicPattern");
    }
    if (currentMusicFileType.value !== originMusicConfig.value.musicFileType) {
        fields.push("musicFileType");
    }
    if (qqMusicCookie.value !== originMusicConfig.value.qqMusicCookie) {
        fields.push("qqMusicCookie");
    }
    return fields;
});
const hasMusicChanges = computed(() => musicChangedFields.value.length > 0);

const pictureChangedFields = computed<(keyof PictureConfigPayload)[]>(() => {
    const fields: (keyof PictureConfigPayload)[] = [];
    if (pictureBaseLocate.value !== originPictureConfig.value.pictureBaseLocate) {
        fields.push("pictureBaseLocate");
    }
    if (currentPictureFileType.value !== originPictureConfig.value.pictureFileType) {
        fields.push("pictureFileType");
    }
    return fields;
});
const hasPictureChanges = computed(() => pictureChangedFields.value.length > 0);

function cancelEditing() {
    setFormByConfig(originConfig.value);
    editEnabled.value = false;
}

function cancelMovieEditing() {
    setMovieFormByConfig(originMovieConfig.value);
    movieEditEnabled.value = false;
}

function cancelSeriesEditing() {
    setSeriesFormByConfig(originSeriesConfig.value);
    seriesEditEnabled.value = false;
}

function cancelMusicEditing() {
    setMusicFormByConfig(originMusicConfig.value);
    musicEditEnabled.value = false;
}

function cancelPictureEditing() {
    setPictureFormByConfig(originPictureConfig.value);
    pictureEditEnabled.value = false;
}

function handleEditToggle(checked: boolean) {
    if (!checked) {
        cancelEditing();
        return;
    }
    editEnabled.value = true;
}

function handleMovieEditToggle(checked: boolean) {
    if (!checked) {
        cancelMovieEditing();
        return;
    }
    movieEditEnabled.value = true;
}

function handleSeriesEditToggle(checked: boolean) {
    if (!checked) {
        cancelSeriesEditing();
        return;
    }
    seriesEditEnabled.value = true;
}

function handleMusicEditToggle(checked: boolean) {
    if (!checked) {
        cancelMusicEditing();
        return;
    }
    musicEditEnabled.value = true;
}

function handlePictureEditToggle(checked: boolean) {
    if (!checked) {
        cancelPictureEditing();
        return;
    }
    pictureEditEnabled.value = true;
}

async function handleSubmit() {
    if (!hasChanges.value) {
        window.$message?.info("未检测到配置变更");
        return;
    }

    const changedKeys = [...changedFields.value];
    const payload: Partial<BookConfigPayload> = {};

    if (changedKeys.includes("bookBaseLocate")) {
        payload.bookBaseLocate = bookBaseLocate.value;
    }
    if (changedKeys.includes("bookPattern")) {
        payload.bookPattern = bookPattern.value;
    }
    if (changedKeys.includes("bookType")) {
        payload.bookType = currentBookType.value;
    }

    submitting.value = true;
    try {
        await updateConfig(payload);
        originConfig.value = {
            bookBaseLocate: bookBaseLocate.value,
            bookPattern: bookPattern.value,
            bookType: currentBookType.value
        };
        editEnabled.value = false;
        changedFieldLabels.value = changedKeys.map((key) => fieldLabelMap[key]);
        showRefreshModal.value = true;
        window.$message?.success("配置更新成功");
    } finally {
        submitting.value = false;
    }
}

async function handleMovieSubmit() {
    if (!hasMovieChanges.value) {
        window.$message?.info("未检测到配置变更");
        return;
    }

    const changedKeys = [...movieChangedFields.value];
    const payload: Partial<MovieConfigPayload> = {};

    if (changedKeys.includes("movieBaseLocate")) {
        payload.movieBaseLocate = movieBaseLocate.value;
    }
    if (changedKeys.includes("moviePathMode")) {
        payload.moviePathMode = moviePathMode.value;
    }
    if (changedKeys.includes("moviePathPattern")) {
        payload.moviePathPattern = moviePathPattern.value;
    }
    if (changedKeys.includes("movieFileType")) {
        payload.movieFileType = currentMovieFileType.value;
    }
    if (changedKeys.includes("moviePattern")) {
        payload.moviePattern = moviePattern.value;
    }
    if (changedKeys.includes("doubanCookie")) {
        payload.doubanCookie = doubanCookie.value;
    }

    movieSubmitting.value = true;
    try {
        await updateMovieConfigApi(payload);
        originMovieConfig.value = {
            movieBaseLocate: movieBaseLocate.value,
            moviePathMode: moviePathMode.value,
            moviePathPattern: moviePathPattern.value,
            movieFileType: currentMovieFileType.value,
            moviePattern: moviePattern.value,
            doubanCookie: doubanCookie.value
        };
        movieEditEnabled.value = false;
        changedMovieFieldLabels.value = changedKeys.map((key) => movieFieldLabelMap[key]);
        showMovieRefreshModal.value = true;
        window.$message?.success("电影配置更新成功");
    } finally {
        movieSubmitting.value = false;
    }
}

async function handleSeriesSubmit() {
    if (!hasSeriesChanges.value) {
        window.$message?.info("未检测到配置变更");
        return;
    }

    const changedKeys = [...seriesChangedFields.value];
    const payload: Partial<SeriesConfigPayload> = {};

    if (changedKeys.includes("seriesBaseLocate")) {
        payload.seriesBaseLocate = seriesBaseLocate.value;
    }
    if (changedKeys.includes("seriesPathPattern")) {
        payload.seriesPathPattern = seriesPathPattern.value;
    }
    if (changedKeys.includes("seriesSeasonPattern")) {
        payload.seriesSeasonPattern = seriesSeasonPattern.value;
    }
    if (changedKeys.includes("seriesEpisodePattern")) {
        payload.seriesEpisodePattern = seriesEpisodePattern.value;
    }
    if (changedKeys.includes("seriesFileType")) {
        payload.seriesFileType = currentSeriesFileType.value;
    }
    if (changedKeys.includes("doubanCookie")) {
        payload.doubanCookie = seriesDoubanCookie.value;
    }

    seriesSubmitting.value = true;
    try {
        await updateSeriesConfigApi(payload);
        originSeriesConfig.value = {
            seriesBaseLocate: seriesBaseLocate.value,
            seriesPathPattern: seriesPathPattern.value,
            seriesSeasonPattern: seriesSeasonPattern.value,
            seriesEpisodePattern: seriesEpisodePattern.value,
            seriesFileType: currentSeriesFileType.value,
            doubanCookie: seriesDoubanCookie.value
        };
        seriesEditEnabled.value = false;
        changedSeriesFieldLabels.value = changedKeys.map((key) => seriesFieldLabelMap[key]);
        showSeriesRefreshModal.value = true;
        window.$message?.success("剧集配置更新成功");
    } finally {
        seriesSubmitting.value = false;
    }
}

async function handleMusicSubmit() {
    if (!hasMusicChanges.value) {
        window.$message?.info("未检测到配置变更");
        return;
    }

    const changedKeys = [...musicChangedFields.value];
    const payload: Partial<MusicConfigPayload> = {};

    if (changedKeys.includes("musicBaseLocate")) {
        payload.musicBaseLocate = musicBaseLocate.value;
    }
    if (changedKeys.includes("musicPattern")) {
        payload.musicPattern = musicPattern.value;
    }
    if (changedKeys.includes("musicFileType")) {
        payload.musicFileType = currentMusicFileType.value;
    }
    if (changedKeys.includes("qqMusicCookie")) {
        payload.qqMusicCookie = qqMusicCookie.value;
    }

    musicSubmitting.value = true;
    try {
        await updateMusicConfigApi(payload);
        originMusicConfig.value = {
            musicBaseLocate: musicBaseLocate.value,
            musicPattern: musicPattern.value,
            musicFileType: currentMusicFileType.value,
            qqMusicCookie: qqMusicCookie.value
        };
        musicEditEnabled.value = false;
        changedMusicFieldLabels.value = changedKeys.map((key) => musicFieldLabelMap[key]);
        showMusicRefreshModal.value = true;
        window.$message?.success("音乐配置更新成功");
    } finally {
        musicSubmitting.value = false;
    }
}

async function handlePictureSubmit() {
    if (!hasPictureChanges.value) {
        window.$message?.info("未检测到配置变更");
        return;
    }

    const changedKeys = [...pictureChangedFields.value];
    const payload: Partial<Record<keyof PictureConfigPayload, string | null>> = {};

    payload.pictureBaseLocate = changedKeys.includes("pictureBaseLocate")
        ? pictureBaseLocate.value
        : null;
    payload.pictureFileType = changedKeys.includes("pictureFileType")
        ? currentPictureFileType.value
        : null;

    pictureSubmitting.value = true;
    try {
        await updatePictureConfigApi(payload);
        originPictureConfig.value = {
            pictureBaseLocate: pictureBaseLocate.value,
            pictureFileType: currentPictureFileType.value
        };
        pictureEditEnabled.value = false;
        changedPictureFieldLabels.value = changedKeys.map((key) => pictureFieldLabelMap[key]);
        showPictureRefreshModal.value = true;
        window.$message?.success("图片配置更新成功");
    } finally {
        pictureSubmitting.value = false;
    }
}

async function refreshMovieDatabase() {
    movieRefreshing.value = true;
    try {
        await refreshMovieDatabaseApi();
        showMovieRefreshModal.value = false;
        window.$message?.success("已触发电影数据库更新");
    } finally {
        movieRefreshing.value = false;
    }
}

async function refreshSeriesDatabase() {
    seriesRefreshing.value = true;
    try {
        await refreshSeriesDatabaseApi();
        showSeriesRefreshModal.value = false;
        window.$message?.success("已触发剧集数据库更新");
    } finally {
        seriesRefreshing.value = false;
    }
}

async function refreshMusicDatabase() {
    musicRefreshing.value = true;
    try {
        await refreshMusicDatabaseApi();
        showMusicRefreshModal.value = false;
        window.$message?.success("已触发音乐数据库更新");
    } finally {
        musicRefreshing.value = false;
    }
}

async function refreshPictureDatabase() {
    pictureRefreshing.value = true;
    try {
        await refreshPictureDatabaseApi();
        showPictureRefreshModal.value = false;
        window.$message?.success("已触发图片数据库更新");
    } finally {
        pictureRefreshing.value = false;
    }
}

async function syncAllQqMusic() {
    musicSyncing.value = true;
    try {
        await syncAllQqMusicApi();
        showMusicSyncModal.value = false;
        window.$message?.success("已触发QQ音乐元数据同步");
    } catch {
        window.$message?.error("QQ音乐元数据同步失败，请检查Cookie配置");
    } finally {
        musicSyncing.value = false;
    }
}

function parseManualSyncId(value: string, label: string): number | null {
    const normalized = value.trim();
    if (!/^[1-9]\d*$/.test(normalized)) {
        window.$message?.warning(`请输入有效的${label}`);
        return null;
    }
    return Number(normalized);
}

async function syncAllDoubanMovie() {
    movieSyncing.value = true;
    try {
        await syncAllDoubanMovieApi();
        showMovieSyncModal.value = false;
        window.$message?.success("已触发豆瓣电影元数据同步");
    } catch {
        window.$message?.error("豆瓣电影元数据同步失败");
    } finally {
        movieSyncing.value = false;
    }
}

async function syncSingleDoubanMovie() {
    const movieId = parseManualSyncId(movieIdToSync.value, "movieId");
    if (movieId == null) {
        return;
    }
    movieSingleSyncing.value = true;
    try {
        await syncDoubanMovieApi(movieId);
        window.$message?.success("已触发单个电影豆瓣元数据同步");
    } catch {
        window.$message?.error("单个电影豆瓣元数据同步失败");
    } finally {
        movieSingleSyncing.value = false;
    }
}

async function syncSingleQqMusic() {
    const trackId = parseManualSyncId(trackIdToSync.value, "trackId");
    if (trackId == null) {
        return;
    }
    musicSingleSyncing.value = true;
    try {
        await syncQqMusicApi(trackId);
        window.$message?.success("已触发单曲QQ音乐元数据同步");
    } catch {
        window.$message?.error("单曲QQ音乐元数据同步失败，请检查trackId或Cookie配置");
    } finally {
        musicSingleSyncing.value = false;
    }
}

async function refreshDatabase() {
    refreshing.value = true;
    try {
        await resetDatabaseApi();
        showRefreshModal.value = false;
        window.$message?.success("已触发数据库更新");
    } finally {
        refreshing.value = false;
    }
}
</script>

<template>
    <div class="config-page">
        <n-scrollbar class="config-page-scroll">
            <section class="config-shell">
            <div class="config-grid">
        <n-card title="书籍管理配置" class="config-card rounded-xl">
            <template #header-extra>
                <div class="flex items-center space-x-3">
                    <span class="text-sm">启用编辑</span>
                    <n-switch
                        :value="editEnabled"
                        :disabled="loading || submitting"
                        @update:value="handleEditToggle"
                    />
                </div>
            </template>

            <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div class="config-item lg:col-span-2">
                    <div class="config-label">书籍本地存储基本位置</div>
                    <n-input
                        v-model:value="bookBaseLocate"
                        :disabled="!editEnabled || submitting || loading"
                        placeholder="请输入基本位置"
                    />
                </div>

                <div class="config-item lg:col-span-2">
                    <div class="config-label">书籍本地存储路径格式</div>
                    <n-input
                        v-model:value="bookPattern"
                        :disabled="!editEnabled || submitting || loading"
                        placeholder="请输入路径格式"
                    />
                </div>

                <div class="config-item lg:col-span-2">
                    <div class="config-label">书籍类型</div>
                    <div class="config-check-group">
                        <n-checkbox-group v-model:value="bookTypeValues">
                            <div class="flex flex-wrap gap-4">
                                <n-checkbox
                                    v-for="type in bookTypeOptions"
                                    :key="type"
                                    :value="type"
                                    :disabled="!editEnabled || submitting || loading"
                                >
                                    {{ type }}
                                </n-checkbox>
                            </div>
                        </n-checkbox-group>
                    </div>
                </div>
            </div>


            <div class="flex flex-col sm:flex-row sm:justify-end gap-3 mt-4">
                <n-button
                    :disabled="!editEnabled || submitting || refreshing || loading"
                    :loading="refreshing"
                    @click="refreshDatabase"
                >
                    全量刷新数据库
                </n-button>
                <n-button v-if="editEnabled" :disabled="submitting" @click="cancelEditing">
                    取消
                </n-button>
                <n-button
                    type="primary"
                    :disabled="!editEnabled || !hasChanges || loading"
                    :loading="submitting"
                    @click="handleSubmit"
                >
                    更新
                </n-button>
            </div>
        </n-card>

        <n-card title="电影管理配置" class="config-card rounded-xl">
            <template #header-extra>
                <div class="flex items-center space-x-3">
                    <span class="text-sm">启用编辑</span>
                    <n-switch
                        :value="movieEditEnabled"
                        :disabled="movieLoading || movieSubmitting"
                        @update:value="handleMovieEditToggle"
                    />
                </div>
            </template>

            <div class="grid grid-cols-1 gap-4">
                <div class="config-item ">
                    <div class="config-label">电影本地存储基本位置</div>
                    <n-input
                        v-model:value="movieBaseLocate"
                        :disabled="!movieEditEnabled || movieSubmitting || movieLoading"
                        placeholder="请输入基本位置"
                    />
                </div>

                <div class="config-item">
                    <div class="config-label">电影路径模式</div>
                    <n-input
                        v-model:value="moviePathMode"
                        :disabled="!movieEditEnabled || movieSubmitting || movieLoading"
                        placeholder="例如：THREE_LEVEL"
                    />
                </div>

                <div class="config-item">
                    <div class="config-label">电影文件类型</div>
                    <div class="config-check-group">
                        <n-checkbox-group v-model:value="movieFileTypeValues">
                            <div class="flex flex-wrap gap-4">
                                <n-checkbox
                                    v-for="type in movieTypeOptions"
                                    :key="type"
                                    :value="type"
                                    :disabled="!movieEditEnabled || movieSubmitting || movieLoading"
                                >
                                    {{ type }}
                                </n-checkbox>
                            </div>
                        </n-checkbox-group>
                    </div>
                </div>

                <div class="config-item">
                    <div class="config-label">电影路径正则</div>
                    <n-input
                        v-model:value="moviePathPattern"
                        :disabled="!movieEditEnabled || movieSubmitting || movieLoading"
                        placeholder="请输入路径正则"
                    />
                </div>

                <div class="config-item">
                    <div class="config-label">电影命名格式</div>
                    <n-input
                        v-model:value="moviePattern"
                        :disabled="!movieEditEnabled || movieSubmitting || movieLoading"
                        placeholder="请输入命名格式"
                    />
                </div>

                <div class="config-item">
                    <div class="config-label">豆瓣Cookie</div>
                    <n-input
                        v-model:value="doubanCookie"
                        :disabled="!movieEditEnabled || movieSubmitting || movieLoading"
                        placeholder="请输入豆瓣Cookie（可选）"
                        type="textarea"
                        :autosize="{ minRows: 2, maxRows: 4 }"
                    />
                </div>
            </div>


            <div class="config-item mt-4">
                <div class="config-label">单个电影豆瓣元数据同步</div>
                <div class="manual-sync-row">
                    <n-input
                        v-model:value="movieIdToSync"
                        :disabled="!movieEditEnabled || movieSingleSyncing || movieLoading"
                        placeholder="请输入 movieId"
                        clearable
                    />
                    <n-button
                        :disabled="!movieEditEnabled || movieSingleSyncing || movieLoading"
                        :loading="movieSingleSyncing"
                        @click="syncSingleDoubanMovie"
                    >
                        同步
                    </n-button>
                </div>
            </div>

            <div class="flex flex-col sm:flex-row sm:justify-end gap-3 mt-4">
                <n-button
                    :disabled="!movieEditEnabled || movieSubmitting || movieRefreshing || movieLoading"
                    :loading="movieRefreshing"
                    @click="refreshMovieDatabase"
                >
                    全量刷新数据库
                </n-button>
                <n-button
                    :disabled="!movieEditEnabled || movieSubmitting || movieSyncing || movieLoading"
                    :loading="movieSyncing"
                    @click="showMovieSyncModal = true"
                >
                    同步豆瓣元数据
                </n-button>
                <n-button
                    v-if="movieEditEnabled"
                    :disabled="movieSubmitting"
                    @click="cancelMovieEditing"
                >
                    取消
                </n-button>
                <n-button
                    type="primary"
                    :disabled="!movieEditEnabled || !hasMovieChanges || movieLoading"
                    :loading="movieSubmitting"
                    @click="handleMovieSubmit"
                >
                    更新
                </n-button>
            </div>
        </n-card>

        <n-card title="剧集管理配置" class="config-card rounded-xl">
            <template #header-extra>
                <div class="flex items-center space-x-3">
                    <span class="text-sm">启用编辑</span>
                    <n-switch
                        :value="seriesEditEnabled"
                        :disabled="seriesLoading || seriesSubmitting"
                        @update:value="handleSeriesEditToggle"
                    />
                </div>
            </template>

            <div class="grid grid-cols-1 gap-4">
                <div class="config-item">
                    <div class="config-label">剧集本地存储基本位置</div>
                    <n-input
                        v-model:value="seriesBaseLocate"
                        :disabled="!seriesEditEnabled || seriesSubmitting || seriesLoading"
                        placeholder="请输入基本位置"
                    />
                </div>

                <div class="config-item">
                    <div class="config-label">剧集文件类型</div>
                    <div class="config-check-group">
                        <n-checkbox-group v-model:value="seriesFileTypeValues">
                            <div class="flex flex-wrap gap-4">
                                <n-checkbox
                                    v-for="type in seriesTypeOptions"
                                    :key="type"
                                    :value="type"
                                    :disabled="!seriesEditEnabled || seriesSubmitting || seriesLoading"
                                >
                                    {{ type }}
                                </n-checkbox>
                            </div>
                        </n-checkbox-group>
                    </div>
                </div>

                <div class="config-item">
                    <div class="config-label">剧集路径正则</div>
                    <n-input
                        v-model:value="seriesPathPattern"
                        :disabled="!seriesEditEnabled || seriesSubmitting || seriesLoading"
                        placeholder="例如：^(美剧|日漫|电视剧)-.+$"
                    />
                </div>

                <div class="config-item">
                    <div class="config-label">剧集季命名格式</div>
                    <n-input
                        v-model:value="seriesSeasonPattern"
                        :disabled="!seriesEditEnabled || seriesSubmitting || seriesLoading"
                        placeholder="{category}-{name}[ 第{season}季]"
                    />
                </div>

                <div class="config-item">
                    <div class="config-label">剧集单集命名格式</div>
                    <n-input
                        v-model:value="seriesEpisodePattern"
                        :disabled="!seriesEditEnabled || seriesSubmitting || seriesLoading"
                        placeholder="{episode} {name}[-{variant}]"
                    />
                </div>

                <div class="config-item">
                    <div class="config-label">豆瓣Cookie</div>
                    <n-input
                        v-model:value="seriesDoubanCookie"
                        :disabled="!seriesEditEnabled || seriesSubmitting || seriesLoading"
                        placeholder="请输入豆瓣Cookie（可选）"
                        type="textarea"
                        :autosize="{ minRows: 2, maxRows: 4 }"
                    />
                </div>
            </div>

            <div class="flex flex-col sm:flex-row sm:justify-end gap-3 mt-4">
                <n-button
                    :disabled="!seriesEditEnabled || seriesSubmitting || seriesRefreshing || seriesLoading"
                    :loading="seriesRefreshing"
                    @click="refreshSeriesDatabase"
                >
                    全量刷新数据库
                </n-button>
                <n-button
                    v-if="seriesEditEnabled"
                    :disabled="seriesSubmitting"
                    @click="cancelSeriesEditing"
                >
                    取消
                </n-button>
                <n-button
                    type="primary"
                    :disabled="!seriesEditEnabled || !hasSeriesChanges || seriesLoading"
                    :loading="seriesSubmitting"
                    @click="handleSeriesSubmit"
                >
                    更新
                </n-button>
            </div>
        </n-card>

        <n-card title="音乐管理配置" class="config-card rounded-xl">
            <template #header-extra>
                <div class="flex items-center space-x-3">
                    <span class="text-sm">启用编辑</span>
                    <n-switch
                        :value="musicEditEnabled"
                        :disabled="musicLoading || musicSubmitting"
                        @update:value="handleMusicEditToggle"
                    />
                </div>
            </template>

            <div class="grid grid-cols-1 gap-4">
                <div class="config-item">
                    <div class="config-label">音乐本地存储基本位置</div>
                    <n-input
                        v-model:value="musicBaseLocate"
                        :disabled="!musicEditEnabled || musicSubmitting || musicLoading"
                        placeholder="请输入基本位置"
                    />
                </div>

                <div class="config-item">
                    <div class="config-label">音乐命名格式</div>
                    <n-input
                        v-model:value="musicPattern"
                        :disabled="!musicEditEnabled || musicSubmitting || musicLoading"
                        placeholder="例如：{artist} - {title}"
                    />
                </div>

                <div class="config-item">
                    <div class="config-label">音乐文件类型</div>
                    <div class="config-check-group">
                        <n-checkbox-group v-model:value="musicFileTypeValues">
                            <div class="flex flex-wrap gap-4">
                                <n-checkbox
                                    v-for="type in musicTypeOptions"
                                    :key="type"
                                    :value="type"
                                    :disabled="!musicEditEnabled || musicSubmitting || musicLoading"
                                >
                                    {{ type }}
                                </n-checkbox>
                            </div>
                        </n-checkbox-group>
                    </div>
                </div>

                <div class="config-item">
                    <div class="config-label">QQ音乐Cookie</div>
                    <n-input
                        v-model:value="qqMusicCookie"
                        :disabled="!musicEditEnabled || musicSubmitting || musicLoading"
                        placeholder="请输入QQ音乐Cookie（可选）"
                        type="textarea"
                        :autosize="{ minRows: 2, maxRows: 4 }"
                    />
                </div>
            </div>


            <div class="config-item mt-4">
                <div class="config-label">单曲QQ音乐元数据同步</div>
                <div class="manual-sync-row">
                    <n-input
                        v-model:value="trackIdToSync"
                        :disabled="!musicEditEnabled || musicSingleSyncing || musicLoading"
                        placeholder="请输入 trackId"
                        clearable
                    />
                    <n-button
                        :disabled="!musicEditEnabled || musicSingleSyncing || musicLoading"
                        :loading="musicSingleSyncing"
                        @click="syncSingleQqMusic"
                    >
                        同步
                    </n-button>
                </div>
            </div>

            <div class="flex flex-col sm:flex-row sm:justify-end gap-3 mt-4">
                <n-button
                    :disabled="!musicEditEnabled || musicSubmitting || musicRefreshing || musicLoading"
                    :loading="musicRefreshing"
                    @click="refreshMusicDatabase"
                >
                    全量刷新数据库
                </n-button>
                <n-button
                    :disabled="!musicEditEnabled || musicSubmitting || musicSyncing || musicLoading"
                    :loading="musicSyncing"
                    @click="showMusicSyncModal = true"
                >
                    同步QQ音乐元数据
                </n-button>
                <n-button
                    v-if="musicEditEnabled"
                    :disabled="musicSubmitting"
                    @click="cancelMusicEditing"
                >
                    取消
                </n-button>
                <n-button
                    type="primary"
                    :disabled="!musicEditEnabled || !hasMusicChanges || musicLoading"
                    :loading="musicSubmitting"
                    @click="handleMusicSubmit"
                >
                    更新
                </n-button>
            </div>
        </n-card>

        <n-card title="照片管理配置" class="config-card rounded-xl">
            <template #header-extra>
                <div class="flex items-center space-x-3">
                    <span class="text-sm">启用编辑</span>
                    <n-switch
                        :value="pictureEditEnabled"
                        :disabled="pictureLoading || pictureSubmitting"
                        @update:value="handlePictureEditToggle"
                    />
                </div>
            </template>

            <div class="grid grid-cols-1 gap-4">
                <div class="config-item">
                    <div class="config-label">图片本地存储基本位置</div>
                    <n-input
                        v-model:value="pictureBaseLocate"
                        :disabled="!pictureEditEnabled || pictureSubmitting || pictureLoading"
                        placeholder="请输入基本位置"
                    />
                </div>

                <div class="config-item">
                    <div class="config-label">图片文件类型</div>
                    <div class="config-check-group">
                        <n-checkbox-group v-model:value="pictureFileTypeValues">
                            <div class="flex flex-wrap gap-4">
                                <n-checkbox
                                    v-for="type in pictureTypeOptions"
                                    :key="type"
                                    :value="type"
                                    :disabled="!pictureEditEnabled || pictureSubmitting || pictureLoading"
                                >
                                    {{ type }}
                                </n-checkbox>
                            </div>
                        </n-checkbox-group>
                    </div>
                </div>
            </div>


            <div class="flex flex-col sm:flex-row sm:justify-end gap-3 mt-4">
                <n-button
                    :disabled="!pictureEditEnabled || pictureSubmitting || pictureRefreshing || pictureLoading"
                    :loading="pictureRefreshing"
                    @click="refreshPictureDatabase"
                >
                    全量刷新数据库
                </n-button>
                <n-button
                    v-if="pictureEditEnabled"
                    :disabled="pictureSubmitting"
                    @click="cancelPictureEditing"
                >
                    取消
                </n-button>
                <n-button
                    type="primary"
                    :disabled="!pictureEditEnabled || !hasPictureChanges || pictureLoading"
                    :loading="pictureSubmitting"
                    @click="handlePictureSubmit"
                >
                    更新
                </n-button>
            </div>
        </n-card>

            </div>

        <n-modal v-model:show="showRefreshModal" :mask-closable="false" class="config-modal-wrap">
            <n-card
                title="同步书籍数据库"
                class="config-modal rounded-xl w-11/12 sm:w-3/5 lg:w-2/5 xl:w-1/3"
                closable
                @close="showRefreshModal = false"
            >
                <div class="space-y-2">
                    <div>检测到以下配置已更新：</div>
                    <div class="text-primary">{{ changedFieldLabels.join("、") }}</div>
                    <div>是否立即更新书籍数据库？</div>
                </div>

                <div class="mt-5 flex justify-end gap-3">
                    <n-button :disabled="refreshing" @click="showRefreshModal = false">
                        稍后更新
                    </n-button>
                    <n-button type="primary" :loading="refreshing" @click="refreshDatabase">
                        立即更新
                    </n-button>
                </div>
            </n-card>
        </n-modal>

        <n-modal v-model:show="showMovieRefreshModal" :mask-closable="false" class="config-modal-wrap">
            <n-card
                title="同步电影数据库"
                class="config-modal rounded-xl w-11/12 sm:w-3/5 lg:w-2/5 xl:w-1/3"
                closable
                @close="showMovieRefreshModal = false"
            >
                <div class="space-y-2">
                    <div>检测到以下配置已更新：</div>
                    <div class="text-primary">{{ changedMovieFieldLabels.join("、") }}</div>
                    <div>是否立即更新电影数据库？</div>
                </div>

                <div class="mt-5 flex justify-end gap-3">
                    <n-button :disabled="movieRefreshing" @click="showMovieRefreshModal = false">
                        稍后更新
                    </n-button>
                    <n-button type="primary" :loading="movieRefreshing" @click="refreshMovieDatabase">
                        立即更新
                    </n-button>
                </div>
            </n-card>
        </n-modal>

        <n-modal v-model:show="showSeriesRefreshModal" :mask-closable="false" class="config-modal-wrap">
            <n-card
                title="同步剧集数据库"
                class="config-modal rounded-xl w-11/12 sm:w-3/5 lg:w-2/5 xl:w-1/3"
                closable
                @close="showSeriesRefreshModal = false"
            >
                <div class="space-y-2">
                    <div>检测到以下配置已更新：</div>
                    <div class="text-primary">{{ changedSeriesFieldLabels.join("、") }}</div>
                    <div>是否立即更新剧集数据库？</div>
                </div>

                <div class="mt-5 flex justify-end gap-3">
                    <n-button :disabled="seriesRefreshing" @click="showSeriesRefreshModal = false">
                        稍后更新
                    </n-button>
                    <n-button type="primary" :loading="seriesRefreshing" @click="refreshSeriesDatabase">
                        立即更新
                    </n-button>
                </div>
            </n-card>
        </n-modal>

        <n-modal v-model:show="showMovieSyncModal" :mask-closable="false" class="config-modal-wrap">
            <n-card
                title="同步豆瓣电影元数据"
                class="config-modal rounded-xl w-11/12 sm:w-3/5 lg:w-2/5 xl:w-1/3"
                closable
                @close="showMovieSyncModal = false"
            >
                <div class="space-y-2">
                    <div>将从豆瓣重新获取所有已有电影的元数据（原名、封面、评分、简介、类型、人员等）。</div>
                    <div>此操作可能需要较长时间，确认继续？</div>
                </div>

                <div class="mt-5 flex justify-end gap-3">
                    <n-button :disabled="movieSyncing" @click="showMovieSyncModal = false">
                        取消
                    </n-button>
                    <n-button type="primary" :loading="movieSyncing" @click="syncAllDoubanMovie">
                        确认同步
                    </n-button>
                </div>
            </n-card>
        </n-modal>

        <n-modal v-model:show="showMusicRefreshModal" :mask-closable="false" class="config-modal-wrap">
            <n-card
                title="同步音乐数据库"
                class="config-modal rounded-xl w-11/12 sm:w-3/5 lg:w-2/5 xl:w-1/3"
                closable
                @close="showMusicRefreshModal = false"
            >
                <div class="space-y-2">
                    <div>检测到以下配置已更新：</div>
                    <div class="text-primary">{{ changedMusicFieldLabels.join("、") }}</div>
                    <div>是否立即更新音乐数据库？</div>
                </div>

                <div class="mt-5 flex justify-end gap-3">
                    <n-button :disabled="musicRefreshing" @click="showMusicRefreshModal = false">
                        稍后更新
                    </n-button>
                    <n-button type="primary" :loading="musicRefreshing" @click="refreshMusicDatabase">
                        立即更新
                    </n-button>
                </div>
            </n-card>
        </n-modal>

        <n-modal v-model:show="showMusicSyncModal" :mask-closable="false" class="config-modal-wrap">
            <n-card
                title="同步QQ音乐元数据"
                class="config-modal rounded-xl w-11/12 sm:w-3/5 lg:w-2/5 xl:w-1/3"
                closable
                @close="showMusicSyncModal = false"
            >
                <div class="space-y-2">
                    <div>将从QQ音乐重新获取所有已有曲目的元数据（标题、歌手、专辑、封面等）。</div>
                    <div>此操作可能需要较长时间，确认继续？</div>
                </div>

                <div class="mt-5 flex justify-end gap-3">
                    <n-button :disabled="musicSyncing" @click="showMusicSyncModal = false">
                        取消
                    </n-button>
                    <n-button type="primary" :loading="musicSyncing" @click="syncAllQqMusic">
                        确认同步
                    </n-button>
                </div>
            </n-card>
        </n-modal>

        <n-modal v-model:show="showPictureRefreshModal" :mask-closable="false" class="config-modal-wrap">
            <n-card
                title="同步照片数据库"
                class="config-modal rounded-xl w-11/12 sm:w-3/5 lg:w-2/5 xl:w-1/3"
                closable
                @close="showPictureRefreshModal = false"
            >
                <div class="space-y-2">
                    <div>检测到以下配置已更新：</div>
                    <div class="text-primary">{{ changedPictureFieldLabels.join("、") }}</div>
                    <div>是否立即更新照片数据库？</div>
                </div>

                <div class="mt-5 flex justify-end gap-3">
                    <n-button :disabled="pictureRefreshing" @click="showPictureRefreshModal = false">
                        稍后更新
                    </n-button>
                    <n-button type="primary" :loading="pictureRefreshing" @click="refreshPictureDatabase">
                        立即更新
                    </n-button>
                </div>
            </n-card>
        </n-modal>
            </section>
        </n-scrollbar>
    </div>
</template>

<style scoped>
.config-page {
    position: relative;
    isolation: isolate;
    height: 100%;
    min-height: 100%;
    min-width: 0;
    color: var(--mc-text);
}

.config-page-scroll {
    width: 100%;
    height: 100%;
    min-height: 0;
}

.config-page-scroll :deep(.n-scrollbar-container),
.config-page-scroll :deep(.n-scrollbar-content) {
    min-height: 100%;
}

.config-shell {
    position: relative;
    display: flex;
    flex-direction: column;
    min-height: 0;
    box-sizing: border-box;
    overflow: hidden;
    padding: 14px;
    background: var(--mc-shell-bg);
    backdrop-filter: blur(9px);
}

.config-shell::before {
    position: absolute;
    inset: 0;
    z-index: 0;
    content: "";
    pointer-events: none;
    background:
        radial-gradient(circle at 18% 22%, var(--mc-card-bg), transparent 45%),
        linear-gradient(180deg, rgba(6, 10, 20, 0.08), rgba(6, 10, 20, 0.18));
}

.config-shell > * {
    position: relative;
    z-index: 1;
}

.config-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 14px;
}

.config-item {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px;
    border: 1px solid var(--mc-border);
    border-radius: 10px;
    background: var(--mc-card-bg);
    box-shadow: var(--mc-highlight);
    transition: background 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
}

.config-item:hover {
    background: var(--mc-card-bg-hover);
    border-color: var(--mc-border-active);
    box-shadow: var(--mc-shadow);
}

.config-label {
    color: var(--mc-text-secondary);
    font-size: 13px;
    font-weight: 600;
}

.config-check-group {
    min-height: 38px;
    padding: 8px 10px;
    border: 1px solid var(--mc-border);
    border-radius: 10px;
    background: var(--mc-panel-bg);
    box-shadow: var(--mc-highlight);
}

.manual-sync-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 10px;
    align-items: center;
}

.config-page .text-sm,
.config-page .space-y-2,
.config-page .mt-5 {
    color: var(--mc-text-secondary);
}

.config-page .text-primary {
    color: var(--mc-accent);
    font-weight: 600;
}

@media (max-width: 1180px) {
    .config-shell {
        overflow: hidden;
        padding: 12px;
    }

    .config-grid {
        grid-template-columns: 1fr;
    }
}

@media (max-width: 620px) {
    .config-shell {
        padding: 10px;
    }

    .config-grid {
        gap: 10px;
    }

    .config-item {
        padding: 9px;
    }

    .manual-sync-row {
        grid-template-columns: 1fr;
    }
}
</style>

<style>
.config-page .config-card {
    --n-border-radius: 12px !important;
    --n-color: var(--mc-panel-bg) !important;
    --n-color-modal: var(--mc-panel-bg) !important;
    --n-border-color: var(--mc-border) !important;
    --n-title-text-color: var(--mc-text) !important;
    --n-text-color: var(--mc-text-secondary) !important;
    --n-box-shadow: none !important;
    border: 1px solid var(--mc-border) !important;
    background: var(--mc-panel-bg) !important;
    backdrop-filter: blur(9px);
    box-shadow: var(--mc-highlight) !important;
}

.config-page .config-card .n-card-header {
    padding-bottom: 14px;
}

.config-page .config-card .n-card-header__main {
    font-weight: 700;
}

.config-page .config-card .n-card-header-extra {
    color: var(--mc-text-secondary);
}

.config-page .n-input,
.config-page .n-input .n-input-wrapper {
    --n-border-radius: 10px !important;
    --n-color: var(--mc-card-bg) !important;
    --n-color-focus: var(--mc-card-bg-hover) !important;
    --n-text-color: var(--mc-text-secondary) !important;
    --n-placeholder-color: var(--mc-text-muted) !important;
    --n-border: 1px solid var(--mc-border) !important;
    --n-border-hover: 1px solid var(--mc-border-active) !important;
    --n-border-focus: 1px solid var(--mc-border-active) !important;
    --n-box-shadow-focus: 0 0 0 2px var(--mc-accent-soft) !important;
    --n-caret-color: var(--mc-accent) !important;
    --n-count-text-color: var(--mc-text-muted) !important;
    box-shadow: var(--mc-highlight);
}

.config-page .n-input .n-input__input-el,
.config-page .n-input .n-input__textarea-el {
    color: var(--mc-text);
}

.config-page .n-button {
    --n-border-radius: 10px !important;
    --n-height-medium: 34px !important;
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

.config-page .n-button--primary-type {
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

.config-page .n-button:hover:not(.n-button--disabled) {
    transform: translateY(-1px);
}

.config-page .n-button:active:not(.n-button--disabled) {
    transform: translateY(0) scale(0.98);
}

.config-page .n-checkbox {
    --n-color: var(--mc-card-bg) !important;
    --n-color-checked: var(--mc-accent) !important;
    --n-border: 1px solid var(--mc-border) !important;
    --n-border-checked: 1px solid var(--mc-accent) !important;
    --n-text-color: var(--mc-text) !important;
    --n-text-color-disabled: var(--mc-text-muted) !important;
}

.config-page .n-switch {
    --n-button-color: #ffffff !important;
    --n-button-box-shadow: 0 1px 3px rgba(15, 23, 42, 0.18), 0 0 0 1px var(--mc-border-strong) !important;
    --n-rail-color: rgba(100, 116, 139, 0.22) !important;
    --n-rail-color-hover: rgba(100, 116, 139, 0.3) !important;
    --n-rail-color-active: var(--mc-accent) !important;
    --n-rail-color-active-hover: var(--mc-accent-hover) !important;
    --n-loading-color: var(--mc-accent) !important;
}

.config-modal-wrap .n-modal-mask {
    background-color: rgba(0, 0, 0, 0.55) !important;
}

.config-modal {
    position: relative;
    --n-border-radius: 14px !important;
    --n-color: var(--mc-panel-bg) !important;
    --n-color-modal: var(--mc-panel-bg) !important;
    --n-color-popover: var(--mc-panel-bg) !important;
    --n-border-color: var(--mc-border-strong) !important;
    --n-text-color: var(--mc-text) !important;
    --n-title-text-color: var(--mc-text) !important;
    --n-title-font-weight: 600 !important;
    border: 1px solid var(--mc-border-strong) !important;
    backdrop-filter: blur(28px) saturate(1.3);
    box-shadow:
        var(--mc-highlight),
        inset 0 0 60px rgba(56, 189, 248, 0.03),
        0 24px 80px rgba(0, 0, 0, 0.5) !important;
}

.config-modal::before {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background: radial-gradient(circle at 30% 10%, var(--mc-accent-soft), transparent 50%);
    content: "";
    pointer-events: none;
}

.config-modal .n-card-header {
    border-bottom: 1px solid var(--mc-border) !important;
    padding-bottom: 14px !important;
}

.config-modal .space-y-2,
.config-modal .mt-5 {
    color: var(--mc-text-secondary);
}

.config-modal .text-primary {
    color: var(--mc-accent);
    font-weight: 600;
}

.config-modal .n-button {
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
    min-width: 88px;
    box-shadow: var(--mc-highlight), 0 10px 22px rgba(15, 23, 42, 0.08);
    transition: transform 0.18s ease, box-shadow 0.18s ease;
}

.config-modal .n-button--primary-type {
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

.config-modal .n-button:hover:not(.n-button--disabled) {
    transform: translateY(-1px);
}

.config-modal .n-button:active:not(.n-button--disabled) {
    transform: translateY(0) scale(0.98);
}
</style>
