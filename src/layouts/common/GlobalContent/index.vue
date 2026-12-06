<template>
    <div :class="{ 'mc-content--padding': showPadding }" class="mc-content">
        <router-view v-slot="{ Component, route }">
            <transition :name="theme.page.animate ? theme.page.animateMode : undefined" appear mode="out-in">
                <keep-alive :include="routeStore.cacheRoutes">
                    <component :is="Component" v-if="app.reloadFlag" :key="route.path"/>
                </keep-alive>
            </transition>
        </router-view>
    </div>
</template>

<script lang="ts" setup>
import {useAppStore, useRouteStore, useThemeStore} from "@/store";
import {onBeforeUnmount, onMounted} from "vue";
import {useNotification, NotificationReactive} from "naive-ui";
import {storage} from "@/utils";

interface Props {
    /** 显示padding */
    showPadding?: boolean;
}

withDefaults(defineProps<Props>(), {
    showPadding: false
});

const app = useAppStore();
const theme = useThemeStore();
const routeStore = useRouteStore();

const notification = useNotification();


let socket: WebSocket | null = null;
let movieSocket: WebSocket | null = null;
let seriesSocket: WebSocket | null = null;
let musicSocket: WebSocket | null = null;
let pictureSocket: WebSocket | null = null;
let noti: NotificationReactive | undefined;
let movieNoti: NotificationReactive | undefined;
let seriesNoti: NotificationReactive | undefined;
let musicNoti: NotificationReactive | undefined;
let pictureNoti: NotificationReactive | undefined;
let bookRetries = 0;
let bookReconnectTimer: ReturnType<typeof setTimeout> | null = null;
let bookStopped = false;
let movieRetries = 0;
let movieReconnectTimer: ReturnType<typeof setTimeout> | null = null;
let movieStopped = false;
let seriesRetries = 0;
let seriesReconnectTimer: ReturnType<typeof setTimeout> | null = null;
let seriesStopped = false;
let musicRetries = 0;
let musicReconnectTimer: ReturnType<typeof setTimeout> | null = null;
let musicStopped = false;
let pictureRetries = 0;
let pictureReconnectTimer: ReturnType<typeof setTimeout> | null = null;
let pictureStopped = false;

const connectWebSocket = () => {
    if (bookStopped) return;
    const baseURL = import.meta.env.VITE_APP_INTERFACE_URL;
    try {
        socket = new WebSocket(baseURL.replace("http", "ws") + "book/ws/refresh-book-status");
    } catch (err) {
        console.error("Book WebSocket 创建失败：", err);
        scheduleBookReconnect();
        return;
    }

    socket.onopen = () => {
        console.log("WebSocket 已连接");
        bookRetries = 0;
    };

    socket.onmessage = (event) => {
        const status = String(event.data ?? "").trim();
        console.log("Book WebSocket " + status);

        if (status === "updating" || status === "refreshing") {
            noti?.destroy();
            noti = notification.create({
                title: "正在更新数据库",
                content: "请稍候，正在扫描书籍文件并同步数据库。",
                type: "info",
                duration: 0,
                closable: false,
            });
            storage.set("bookRefreshing", true);
        } else if (status === "success") {
            storage.set("bookRefreshing", false);
            noti?.destroy();
            notification.create({
                title: "更新成功",
                content: "书籍数据库已成功更新。",
                type: "success",
                duration: 3000,
            });
        } else if (status === "fail" || status === "error") {
            storage.set("bookRefreshing", false);
            noti?.destroy();
            notification.create({
                title: "更新失败",
                content: "数据库更新过程中发生错误，请稍后再试。",
                type: "error",
                duration: 5000,
            });
        }
    };

    socket.onclose = () => {
        console.log("WebSocket 已关闭");
        socket = null;
        scheduleBookReconnect();
    };

    socket.onerror = (err) => {
        console.error("WebSocket 错误：", err);
    };
};

function scheduleBookReconnect(): void {
    if (bookStopped) return;
    if (bookReconnectTimer) clearTimeout(bookReconnectTimer);
    const delay = Math.min(30000, 1000 * Math.pow(2, bookRetries));
    bookRetries += 1;
    bookReconnectTimer = setTimeout(() => connectWebSocket(), delay);
}
const connectMovieWebSocket = () => {
    if (movieStopped) return;
    const baseURL = import.meta.env.VITE_APP_INTERFACE_URL;
    try {
        movieSocket = new WebSocket(baseURL.replace("http", "ws") + "movie/ws/refresh-movie-status");
    } catch (err) {
        console.error("Movie WebSocket 创建失败：", err);
        scheduleMovieReconnect();
        return;
    }

    movieSocket.onopen = () => {
        console.log("Movie WebSocket 已连接");
        movieRetries = 0;
    };

    movieSocket.onmessage = (event) => {
        const status = String(event.data ?? "").trim();
        console.log("Movie WebSocket " + status);

        if (status === "updating" || status === "refreshing") {
            movieNoti = notification.create({
                title: "正在更新数据库",
                content: "请稍候，正在扫描电影文件并同步数据库。",
                type: "info",
                duration: 0,
                closable: false,
            });
            storage.set("movieRefreshing", true);
        } else if (status === "success") {
            storage.set("movieRefreshing", false);
            movieNoti?.destroy();
            notification.create({
                title: "更新成功",
                content: "电影数据库已成功更新。",
                type: "success",
                duration: 3000,
            });
        } else if (status === "fail" || status === "error") {
            storage.set("movieRefreshing", false);
            movieNoti?.destroy();
            notification.create({
                title: "更新失败",
                content: "电影数据库更新过程中发生错误，请稍后再试。",
                type: "error",
                duration: 5000,
            });
        }
    };

    movieSocket.onclose = () => {
        console.log("Movie WebSocket 已关闭");
        movieSocket = null;
        scheduleMovieReconnect();
    };

    movieSocket.onerror = (err) => {
        console.error("Movie WebSocket 错误：", err);
    };
};

function scheduleMovieReconnect(): void {
    if (movieStopped) return;
    if (movieReconnectTimer) clearTimeout(movieReconnectTimer);
    const delay = Math.min(30000, 1000 * Math.pow(2, movieRetries));
    movieRetries += 1;
    movieReconnectTimer = setTimeout(() => connectMovieWebSocket(), delay);
}

const connectSeriesWebSocket = () => {
    if (seriesStopped) return;
    const baseURL = import.meta.env.VITE_APP_INTERFACE_URL;
    try {
        seriesSocket = new WebSocket(baseURL.replace("http", "ws") + "series/ws/refresh-series-status");
    } catch (err) {
        console.error("Series WebSocket 创建失败：", err);
        scheduleSeriesReconnect();
        return;
    }

    seriesSocket.onopen = () => {
        console.log("Series WebSocket 已连接");
        seriesRetries = 0;
    };

    seriesSocket.onmessage = (event) => {
        const status = String(event.data ?? "").trim();
        console.log("Series WebSocket " + status);

        if (status === "updating" || status === "refreshing") {
            seriesNoti = notification.create({
                title: "正在更新数据库",
                content: "请稍候，正在扫描剧集文件并同步数据库。",
                type: "info",
                duration: 0,
                closable: false,
            });
            storage.set("seriesRefreshing", true);
        } else if (status === "success") {
            storage.set("seriesRefreshing", false);
            seriesNoti?.destroy();
            notification.create({
                title: "更新成功",
                content: "剧集数据库已成功更新。",
                type: "success",
                duration: 3000,
            });
        } else if (status === "fail" || status === "error") {
            storage.set("seriesRefreshing", false);
            seriesNoti?.destroy();
            notification.create({
                title: "更新失败",
                content: "剧集数据库更新过程中发生错误，请稍后再试。",
                type: "error",
                duration: 5000,
            });
        }
    };

    seriesSocket.onclose = () => {
        console.log("Series WebSocket 已关闭");
        seriesSocket = null;
        scheduleSeriesReconnect();
    };

    seriesSocket.onerror = (err) => {
        console.error("Series WebSocket 错误：", err);
    };
};

function scheduleSeriesReconnect(): void {
    if (seriesStopped) return;
    if (seriesReconnectTimer) clearTimeout(seriesReconnectTimer);
    const delay = Math.min(30000, 1000 * Math.pow(2, seriesRetries));
    seriesRetries += 1;
    seriesReconnectTimer = setTimeout(() => connectSeriesWebSocket(), delay);
}

const connectMusicWebSocket = () => {
    if (musicStopped) return;
    const baseURL = import.meta.env.VITE_APP_INTERFACE_URL;
    try {
        musicSocket = new WebSocket(baseURL.replace("http", "ws") + "music/ws/refresh-music-status");
    } catch (err) {
        console.error("Music WebSocket 创建失败：", err);
        scheduleMusicReconnect();
        return;
    }

    musicSocket.onopen = () => {
        console.log("Music WebSocket 已连接");
        musicRetries = 0;
    };

    musicSocket.onmessage = (event) => {
        const status = String(event.data ?? "").trim();
        console.log("Music WebSocket " + status);

        if (status === "updating" || status === "refreshing") {
            musicNoti = notification.create({
                title: "正在更新数据库",
                content: "请稍候，正在扫描音乐文件并同步数据库。",
                type: "info",
                duration: 0,
                closable: false,
            });
            storage.set("musicRefreshing", true);
        } else if (status === "success") {
            storage.set("musicRefreshing", false);
            musicNoti?.destroy();
            notification.create({
                title: "更新成功",
                content: "音乐数据库已成功更新。",
                type: "success",
                duration: 3000,
            });
        } else if (status === "fail" || status === "error") {
            storage.set("musicRefreshing", false);
            musicNoti?.destroy();
            notification.create({
                title: "更新失败",
                content: "音乐数据库更新过程中发生错误，请稍后再试。",
                type: "error",
                duration: 5000,
            });
        }
    };

    musicSocket.onclose = () => {
        console.log("Music WebSocket 已关闭");
        musicSocket = null;
        scheduleMusicReconnect();
    };

    musicSocket.onerror = (err) => {
        console.error("Music WebSocket 错误：", err);
    };
};

function scheduleMusicReconnect(): void {
    if (musicStopped) return;
    if (musicReconnectTimer) clearTimeout(musicReconnectTimer);
    const delay = Math.min(30000, 1000 * Math.pow(2, musicRetries));
    musicRetries += 1;
    musicReconnectTimer = setTimeout(() => connectMusicWebSocket(), delay);
}

const connectPictureWebSocket = () => {
    if (pictureStopped) return;
    const baseURL = import.meta.env.VITE_APP_INTERFACE_URL;
    try {
        pictureSocket = new WebSocket(baseURL.replace("http", "ws") + "picture/ws/refresh-picture-status");
    } catch (err) {
        console.error("Picture WebSocket 创建失败：", err);
        schedulePictureReconnect();
        return;
    }

    pictureSocket.onopen = () => {
        console.log("Picture WebSocket 已连接");
        pictureRetries = 0;
    };

    pictureSocket.onmessage = (event) => {
        const status = String(event.data ?? "").trim();
        console.log("Picture WebSocket " + status);

        if (status === "updating" || status === "refreshing") {
            pictureNoti = notification.create({
                title: "正在更新数据库",
                content: "请稍候，正在扫描图片文件并同步数据库。",
                type: "info",
                duration: 0,
                closable: false,
            });
            storage.set("pictureRefreshing", true);
        } else if (status === "success") {
            storage.set("pictureRefreshing", false);
            pictureNoti?.destroy();
            notification.create({
                title: "更新成功",
                content: "图片数据库已成功更新。",
                type: "success",
                duration: 3000,
            });
        } else if (status === "fail" || status === "error") {
            storage.set("pictureRefreshing", false);
            pictureNoti?.destroy();
            notification.create({
                title: "更新失败",
                content: "图片数据库更新过程中发生错误，请稍后再试。",
                type: "error",
                duration: 5000,
            });
        }
    };

    pictureSocket.onclose = () => {
        console.log("Picture WebSocket 已关闭");
        pictureSocket = null;
        schedulePictureReconnect();
    };

    pictureSocket.onerror = (err) => {
        console.error("Picture WebSocket 错误：", err);
    };
};

function schedulePictureReconnect(): void {
    if (pictureStopped) return;
    if (pictureReconnectTimer) clearTimeout(pictureReconnectTimer);
    const delay = Math.min(30000, 1000 * Math.pow(2, pictureRetries));
    pictureRetries += 1;
    pictureReconnectTimer = setTimeout(() => connectPictureWebSocket(), delay);
}

onMounted(() => {
    if (storage.get("bookRefreshing") === true) {
        noti = notification.create({
            title: "正在更新数据库",
            content: "请稍候，正在扫描书籍文件并同步数据库。",
            type: "info",
            duration: 0,
            closable: false,
        });
    }
    if (storage.get("movieRefreshing") === true) {
        movieNoti = notification.create({
            title: "正在更新数据库",
            content: "请稍候，正在扫描电影文件并同步数据库。",
            type: "info",
            duration: 0,
            closable: false,
        });
    }
    if (storage.get("seriesRefreshing") === true) {
        seriesNoti = notification.create({
            title: "正在更新数据库",
            content: "请稍候，正在扫描剧集文件并同步数据库。",
            type: "info",
            duration: 0,
            closable: false,
        });
    }
    if (storage.get("musicRefreshing") === true) {
        musicNoti = notification.create({
            title: "正在更新数据库",
            content: "请稍候，正在扫描音乐文件并同步数据库。",
            type: "info",
            duration: 0,
            closable: false,
        });
    }
    if (storage.get("pictureRefreshing") === true) {
        pictureNoti = notification.create({
            title: "正在更新数据库",
            content: "请稍候，正在扫描图片文件并同步数据库。",
            type: "info",
            duration: 0,
            closable: false,
        });
    }
    connectWebSocket();
    connectMovieWebSocket();
    connectSeriesWebSocket();
    connectMusicWebSocket();
    connectPictureWebSocket();
});
onBeforeUnmount(() => {
    bookStopped = true;
    movieStopped = true;
    seriesStopped = true;
    musicStopped = true;
    pictureStopped = true;
    if (bookReconnectTimer) {
        clearTimeout(bookReconnectTimer);
        bookReconnectTimer = null;
    }
    if (movieReconnectTimer) {
        clearTimeout(movieReconnectTimer);
        movieReconnectTimer = null;
    }
    if (seriesReconnectTimer) {
        clearTimeout(seriesReconnectTimer);
        seriesReconnectTimer = null;
    }
    if (musicReconnectTimer) {
        clearTimeout(musicReconnectTimer);
        musicReconnectTimer = null;
    }
    if (pictureReconnectTimer) {
        clearTimeout(pictureReconnectTimer);
        pictureReconnectTimer = null;
    }
    socket?.close();
    movieSocket?.close();
    seriesSocket?.close();
    musicSocket?.close();
    pictureSocket?.close();
});

</script>
<style scoped>
.mc-content {
    display: flex;
    flex-direction: column;
    width: 100%;
    height: 100%;
    overflow: auto;
    background: var(--mc-page-bg);
    color: var(--mc-text);
    transition: background 0.3s ease, color 0.3s ease;
}

.mc-content--padding {
    padding: 16px;
    box-sizing: border-box;
}
</style>
