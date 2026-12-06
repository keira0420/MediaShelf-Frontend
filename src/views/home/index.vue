<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { Icon } from "@iconify/vue";
import { countMusicAlbumsApi, countMusicApi, listMusicPlaylistApi } from "@/apis";
import { countMoviesApi } from "@/apis";
import { countPictureFilesApi } from "@/apis";
import { countBooksApi } from "@/apis";
import { useThemeStore } from "@/store";
import { useBasicLayout, useRouterPush } from "@/composables";
import type { RouteLocationRaw } from "vue-router";

const theme = useThemeStore();
const { routerPush } = useRouterPush();
const { isMobile } = useBasicLayout();
const bottomNavHeight = 60;
const pageMinHeight = computed(() => {
    if (isMobile.value) {
        return `calc(100dvh - ${theme.header.height + bottomNavHeight}px)`;
    }

    return `calc(100vh - ${theme.header.height + theme.tab.height}px)`;
});

interface ModuleCard {
    key: string;
    title: string;
    desc: string;
    icon: string;
    accent: string;
    gradient: string;
    to: RouteLocationRaw;
    countLabel: string;
    count: number;
}

const loading = ref(true);
const bookCount = ref(0);
const movieCount = ref(0);
const musicCount = ref(0);
const albumCount = ref(0);
const playlistCount = ref(0);
const pictureCount = ref(0);

const greeting = computed(() => {
    const h = new Date().getHours();
    if (h < 6) return "夜深了";
    if (h < 11) return "早上好";
    if (h < 14) return "中午好";
    if (h < 18) return "下午好";
    if (h < 22) return "晚上好";
    return "夜深了";
});

const today = computed(() => {
    const d = new Date();
    const weekday = ["日", "一", "二", "三", "四", "五", "六"][d.getDay()];
    return `${d.getFullYear()}年 ${d.getMonth() + 1}月 ${d.getDate()}日 · 星期${weekday}`;
});

const modules = computed<ModuleCard[]>(() => [
    {
        key: "movie",
        title: "电影",
        desc: "走进你的私人影院，让光影流转于每一寸时光。",
        icon: "material-symbols:movie",
        accent: "#f59e0b",
        gradient: "linear-gradient(135deg, rgba(249, 115, 22, 0.85), rgba(244, 63, 94, 0.78))",
        to: "/movie",
        countLabel: "部影片",
        count: movieCount.value
    },
    {
        key: "book",
        title: "书籍",
        desc: "在静默的纸页间，安放每一颗渴望远行的心。",
        icon: "material-symbols:book-2",
        accent: "#10b981",
        gradient: "linear-gradient(135deg, rgba(16, 185, 129, 0.85), rgba(5, 150, 105, 0.78))",
        to: "/book",
        countLabel: "卷藏书",
        count: bookCount.value
    },
    {
        key: "music",
        title: "音乐",
        desc: "拾起散落的音符，让旋律成为记忆的回声。",
        icon: "material-symbols:library-music-rounded",
        accent: "#38bdf8",
        gradient: "linear-gradient(135deg, rgba(56, 189, 248, 0.85), rgba(99, 102, 241, 0.78))",
        to: "/music",
        countLabel: "首曲目",
        count: musicCount.value
    },
    {
        key: "picture",
        title: "照片",
        desc: "走进镜头封存的光影，回望每一次定格的瞬间。",
        icon: "material-symbols:photo-library-rounded",
        accent: "#a855f7",
        gradient: "linear-gradient(135deg, rgba(168, 85, 247, 0.85), rgba(217, 70, 239, 0.78))",
        to: "/picture",
        countLabel: "张照片",
        count: pictureCount.value
    },
    {
        key: "config",
        title: "管理",
        desc: "梳理图书馆与媒体库，让中心运转如风。",
        icon: "material-symbols:settings-account-box-outline-sharp",
        accent: "#94a3b8",
        gradient: "linear-gradient(135deg, rgba(148, 163, 184, 0.85), rgba(71, 85, 105, 0.78))",
        to: "/config",
        countLabel: "个模块",
        count: 4
    }
]);

const albumCountText = computed(() => `${albumCount.value} 张专辑`);

function goto(to: RouteLocationRaw): void {
    routerPush(to);
}

async function fetchStats(): Promise<void> {
    loading.value = true;
    const tasks: Promise<void>[] = [
        (async () => {
            try {
                const count = await countMusicApi();
                musicCount.value = Number(count || 0);
            } catch (error) {
                console.error(error);
            }
        })(),
        (async () => {
            try {
                const count = await countMusicAlbumsApi();
                albumCount.value = Number(count || 0);
            } catch (error) {
                console.error(error);
            }
        })(),
        (async () => {
            try {
                const playlists = await listMusicPlaylistApi();
                playlistCount.value = Array.isArray(playlists) ? playlists.length : 0;
            } catch (error) {
                console.error(error);
            }
        })(),
        (async () => {
            try {
                const count = await countMoviesApi();
                movieCount.value = Number(count || 0);
            } catch (error) {
                console.error(error);
            }
        })(),
        (async () => {
            try {
                const count = await countBooksApi();
                bookCount.value = Number(count || 0);
            } catch (error) {
                console.error(error);
            }
        })(),
        (async () => {
            try {
                const count = await countPictureFilesApi();
                pictureCount.value = Number(count || 0);
            } catch (error) {
                console.error(error);
            }
        })()
    ];
    await Promise.all(tasks).finally(() => {
        loading.value = false;
    });
}

onMounted(() => {
    fetchStats();
});
</script>

<template>
    <div class="home-page-root">
        <n-scrollbar class="home-page-scroll">
            <div class="home-page" :class="{ 'home-page--dark': theme.darkMode }" :style="{ minHeight: pageMinHeight }">
                <section class="home-shell">
                    <div class="home-hero mc-glass">
                        <div class="home-hero-bg" />
                        <div class="home-hero-inner">
                            <div class="home-hero-title">
                                <span class="home-hero-hi">{{ greeting }}</span>
                                <span class="home-hero-sub">欢迎回到拾藏 MediaShelf</span>
                            </div>
                            <div class="home-hero-meta">
                                <span class="home-hero-date">
                                    <Icon icon="material-symbols:calendar-month-rounded" :width="16" :height="16" />
                                    {{ today }}
                                </span>
                                <span v-if="loading" class="home-hero-badge">
                                    <Icon icon="material-symbols:progress-activity" :width="14" :height="14" />
                                    正在加载资源
                                </span>
                                <span v-else class="home-hero-badge">
                                    <Icon icon="material-symbols:check-circle-rounded" :width="14" :height="14" />
                                    资源已就绪
                                </span>
                            </div>
                        </div>
                    </div>

                    <div class="home-stats">
                        <div class="home-stat mc-glass">
                            <div class="home-stat-icon" style="--stat-color: #38bdf8;">
                                <Icon icon="material-symbols:library-music-rounded" :width="20" :height="20" />
                            </div>
                            <div class="home-stat-body">
                                <div class="home-stat-value">{{ musicCount }}</div>
                                <div class="home-stat-label">音乐曲目</div>
                            </div>
                            <div class="home-stat-side">{{ albumCountText }}</div>
                        </div>

                        <div class="home-stat mc-glass">
                            <div class="home-stat-icon" style="--stat-color: #f59e0b;">
                                <Icon icon="material-symbols:movie" :width="20" :height="20" />
                            </div>
                            <div class="home-stat-body">
                                <div class="home-stat-value">{{ movieCount }}</div>
                                <div class="home-stat-label">影视收录</div>
                            </div>
                            <div class="home-stat-side">影片库</div>
                        </div>

                        <div class="home-stat mc-glass">
                            <div class="home-stat-icon" style="--stat-color: #10b981;">
                                <Icon icon="material-symbols:book-2" :width="20" :height="20" />
                            </div>
                            <div class="home-stat-body">
                                <div class="home-stat-value">{{ bookCount }}</div>
                                <div class="home-stat-label">藏书卷数</div>
                            </div>
                            <div class="home-stat-side">知识库</div>
                        </div>

                        <div class="home-stat mc-glass">
                            <div class="home-stat-icon" style="--stat-color: #a855f7;">
                                <Icon icon="material-symbols:photo-library-rounded" :width="20" :height="20" />
                            </div>
                            <div class="home-stat-body">
                                <div class="home-stat-value">{{ pictureCount }}</div>
                                <div class="home-stat-label">图片资源</div>
                            </div>
                            <div class="home-stat-side">影像库</div>
                        </div>
                    </div>

                    <header class="home-section-head mc-glass">
                        <div class="home-section-title">
                            <Icon icon="material-symbols:grid-view-rounded" :width="18" :height="18" />
                            媒体模块导航
                        </div>
                        <div class="home-section-sub">选择一个模块，开启你今天的私人媒体之旅。</div>
                    </header>

                    <div class="home-grid">
                        <div v-for="item in modules" :key="item.key" class="home-card mc-glass-interactive" role="button" tabindex="0" :style="{ '--card-accent': item.accent, '--card-gradient': item.gradient }" @click="goto(item.to)" @keydown.enter="goto(item.to)">
                            <div class="home-card-cover">
                                <div class="home-card-cover-veil" />
                                <Icon :icon="item.icon" :width="34" :height="34" />
                            </div>
                            <div class="home-card-body">
                                <div class="home-card-title">{{ item.title }}</div>
                                <div class="home-card-desc">{{ item.desc }}</div>
                                <div class="home-card-foot">
                                    <span class="home-card-count">
                                        <Icon icon="material-symbols:circle-rounded" :width="8" :height="8" />
                                        {{ item.count }} {{ item.countLabel }}
                                    </span>
                                    <span class="home-card-enter">
                                        进入
                                        <Icon icon="material-symbols:arrow-forward-rounded" :width="16" :height="16" />
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>
            </div>
        </n-scrollbar>
    </div>
</template>

<style scoped>
.home-page-root {
    width: 100%;
    height: 100%;
    min-height: 0;
}

.home-page-scroll {
    width: 100%;
    height: 100%;
}

.home-page-scroll :deep(.n-scrollbar-container),
.home-page-scroll :deep(.n-scrollbar-content) {
    min-height: 100%;
}

.home-page {
    position: relative;
    isolation: isolate;
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
    min-height: 100%;
    margin: 0;
    box-sizing: border-box;
    color: var(--mc-text);
}

.home-shell {
    position: relative;
    z-index: 2;
    display: flex;
    flex-direction: column;
    gap: 14px;
    flex: 1 1 auto;
    min-height: 100%;
    box-sizing: border-box;
    padding: 14px;
    background: var(--mc-shell-bg);
    backdrop-filter: blur(9px);
}

.home-shell::before {
    position: absolute;
    inset: 0;
    z-index: 0;
    content: "";
    pointer-events: none;
    background:
        radial-gradient(circle at 18% 22%, var(--mc-card-bg), transparent 45%),
        linear-gradient(180deg, rgba(6, 10, 20, 0.1), rgba(6, 10, 20, 0.22));
}

.home-shell>* {
    position: relative;
    z-index: 1;
}

/* ---------- Hero 欢迎区 ---------- */

.home-hero {
    position: relative;
    overflow: hidden;
    padding: 28px 32px;
    border-radius: var(--mc-radius);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 18px;
    flex-shrink: 0;
    min-height: 104px;
}

.home-hero-bg {
    position: absolute;
    inset: 0;
    z-index: 0;
    background:
        radial-gradient(circle at 84% 16%, rgba(56, 189, 248, 0.32), transparent 46%),
        radial-gradient(circle at 14% 88%, rgba(168, 85, 247, 0.28), transparent 48%),
        linear-gradient(120deg, rgba(2, 132, 199, 0.18), rgba(99, 102, 241, 0.16));
    opacity: 0.9;
}

.home-page--dark .home-hero-bg {
    background:
        radial-gradient(circle at 84% 16%, rgba(56, 189, 248, 0.42), transparent 46%),
        radial-gradient(circle at 14% 88%, rgba(168, 85, 247, 0.4), transparent 48%),
        linear-gradient(120deg, rgba(56, 189, 248, 0.22), rgba(99, 102, 241, 0.2));
}

.home-hero-inner {
    position: relative;
    z-index: 1;
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 16px;
    width: 100%;
}

.home-hero-title {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
}

.home-hero-hi {
    font-size: 28px;
    font-weight: 800;
    line-height: 1.2;
    background: linear-gradient(120deg, var(--mc-text), var(--mc-accent));
    -webkit-background-clip: text;
    background-clip: text;
    -webkit-text-fill-color: transparent;
    letter-spacing: 1px;
}

.home-hero-sub {
    font-size: 14px;
    color: var(--mc-text-secondary);
}

.home-hero-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px;
    color: var(--mc-text-secondary);
    font-size: 13px;
}

.home-hero-date {
    display: inline-flex;
    align-items: center;
    gap: 6px;
}

.home-hero-badge {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 12px;
    border-radius: 999px;
    background: var(--mc-accent-soft);
    border: 1px solid var(--mc-border-active);
    color: var(--mc-accent);
    font-size: 12px;
    font-weight: 600;
}

/* ---------- 顶部统计 ---------- */

.home-stats {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
    gap: 12px;
    flex-shrink: 0;
}

.home-stat {
    display: grid;
    grid-template-columns: 44px 1fr auto;
    gap: 12px;
    align-items: center;
    padding: 14px 16px;
}

.home-stat-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    border-radius: 12px;
    color: var(--stat-color, var(--mc-accent));
    background: color-mix(in srgb, var(--stat-color, var(--mc-accent)) 18%, transparent);
    border: 1px solid color-mix(in srgb, var(--stat-color, var(--mc-accent)) 36%, transparent);
    transition: transform 0.2s ease;
}

.home-stat:hover .home-stat-icon {
    transform: scale(1.08);
}

.home-stat-body {
    min-width: 0;
}

.home-stat-value {
    font-size: 22px;
    font-weight: 800;
    color: var(--mc-text);
    line-height: 1.1;
}

.home-stat-label {
    margin-top: 2px;
    font-size: 12px;
    color: var(--mc-text-secondary);
}

.home-stat-side {
    font-size: 11px;
    color: var(--mc-text-muted);
    text-align: right;
    white-space: nowrap;
}

/* ---------- 区块标题 ---------- */

.home-section-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 12px 18px;
    margin-top: 4px;
    flex-shrink: 0;
}

.home-section-title {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 15px;
    font-weight: 700;
    color: var(--mc-text);
}

.home-section-title> :deep(svg),
.home-section-title>svg {
    color: var(--mc-accent);
}

.home-section-sub {
    font-size: 12px;
    color: var(--mc-text-secondary);
}

/* ---------- 模块卡片网格 ---------- */

.home-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
    gap: 14px;
    flex: 1 1 auto;
    align-content: start;
}

.home-card {
    position: relative;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    padding: 0;
}

.home-card:focus-visible {
    outline: 2px solid var(--mc-border-active);
    outline-offset: 2px;
}

.home-card-cover {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    padding: 18px 22px 22px;
    min-height: 96px;
    color: #ffffff;
    background: var(--card-gradient, var(--mc-accent-soft));
    box-shadow: inset 0 -26px 40px -22px rgba(0, 0, 0, 0.42);
}

.home-card-cover-veil {
    position: absolute;
    inset: 0;
    background:
        radial-gradient(circle at 86% 18%, rgba(255, 255, 255, 0.35), transparent 50%),
        radial-gradient(circle at 12% 88%, rgba(255, 255, 255, 0.12), transparent 45%);
    pointer-events: none;
}

.home-card-cover> :deep(svg),
.home-card-cover>svg {
    filter: drop-shadow(0 4px 14px rgba(0, 0, 0, 0.28));
    transition: transform 0.3s ease;
}

.home-card:hover .home-card-cover> :deep(svg),
.home-card:hover .home-card-cover>svg {
    transform: scale(1.12) rotate(-4deg);
}

.home-card-body {
    padding: 14px 18px 18px;
    display: flex;
    flex-direction: column;
    gap: 8px;
}

.home-card-title {
    font-size: 17px;
    font-weight: 800;
    color: var(--mc-text);
}

.home-card-title::before {
    content: "";
    display: inline-block;
    width: 4px;
    height: 16px;
    margin-right: 8px;
    vertical-align: -3px;
    border-radius: 4px;
    background: var(--card-accent, var(--mc-accent));
}

.home-card-desc {
    font-size: 12.5px;
    line-height: 1.7;
    color: var(--mc-text-secondary);
    min-height: 44px;
}

.home-card-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-top: 4px;
}

.home-card-count {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    color: var(--mc-text-muted);
}

.home-card-count> :deep(svg),
.home-card-count>svg {
    color: var(--card-accent, var(--mc-accent));
}

.home-card-enter {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 12px;
    font-weight: 600;
    color: var(--mc-accent);
}

.home-card-enter> :deep(svg),
.home-card-enter>svg {
    transition: transform 0.2s ease;
}

.home-card:hover .home-card-enter> :deep(svg),
.home-card:hover .home-card-enter>svg {
    transform: translateX(4px);
}

/* ---------- 响应式 ---------- */

@media (max-width: 720px) {
    .home-shell {
        padding: 10px;
        gap: 10px;
    }

    .home-hero {
        padding: 20px 18px;
        min-height: 92px;
    }

    .home-hero-inner {
        flex-direction: column;
        align-items: flex-start;
        gap: 12px;
    }

    .home-hero-hi {
        font-size: 22px;
    }

    .home-hero-meta {
        font-size: 12px;
    }

    .home-stats {
        grid-template-columns: repeat(2, 1fr);
        gap: 10px;
    }

    .home-stat {
        padding: 12px 12px;
        grid-template-columns: 38px 1fr;
    }

    .home-stat-side {
        display: none;
    }

    .home-stat-icon {
        width: 38px;
        height: 38px;
    }

    .home-stat-value {
        font-size: 18px;
    }

    .home-section-head {
        padding: 10px 14px;
    }

    .home-grid {
        grid-template-columns: 1fr;
        gap: 12px;
    }

    .home-card-cover {
        min-height: 76px;
        padding: 14px 18px 16px;
    }

    .home-card-desc {
        min-height: 0;
    }
}
</style>
