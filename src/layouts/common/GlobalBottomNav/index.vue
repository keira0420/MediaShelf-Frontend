<template>
    <div class="mc-bottomnav">
        <button
            v-for="item in items"
            :key="item.name"
            type="button"
            class="mc-bottomnav-item"
            :class="{ 'is-active': isActive(item.name) }"
            @click="go(item.path)"
        >
            <span class="mc-bottomnav-icon">
                <Icon :icon="item.icon" :width="22" :height="22" />
            </span>
            <span class="mc-bottomnav-label">{{ item.label }}</span>
        </button>
    </div>
</template>

<script lang="ts" setup>
import { computed } from "vue";
import { useRoute } from "vue-router";
import { Icon } from "@iconify/vue";
import { useRouterPush } from "@/composables";
import { sidebarRoutes } from "@/router/routes";

interface BottomItem {
    name: string;
    path: string;
    label: string;
    icon: string;
}

const MAIN_PAGES = ["book", "movie", "series", "music", "picture", "config"];

const items = computed<BottomItem[]>(() =>
    sidebarRoutes
        .filter(r => MAIN_PAGES.includes(r.name as string))
        .map(r => ({
            name: r.name as string,
            path: r.path,
            label: r.meta.title,
            icon: r.meta.icon as string
        }))
);

const route = useRoute();
const { routerPush } = useRouterPush();

function isActive(name: string): boolean {
    const current = route.name as string;
    if (!current) return false;
    if (current === name) return true;
    // 详情页归属高亮主项
    if (current.startsWith(name + "-")) return true;
    return false;
}

function go(path: string): void {
    routerPush(path);
}
</script>

<style scoped>
.mc-bottomnav {
    display: flex;
    align-items: stretch;
    justify-content: space-around;
    width: 100%;
    height: 60px;
    padding-bottom: env(safe-area-inset-bottom, 0);
    box-sizing: border-box;
    background: var(--mc-bottomnav-bg);
    backdrop-filter: blur(var(--mc-blur));
    -webkit-backdrop-filter: blur(var(--mc-blur));
    border-top: 1px solid var(--mc-border);
    box-shadow: var(--mc-highlight);
}

.mc-bottomnav-item {
    flex: 1 1 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    padding: 6px 2px;
    background: transparent;
    border: none;
    color: var(--mc-text-muted);
    cursor: pointer;
    transition: color 0.2s ease, transform 0.2s ease;
}

.mc-bottomnav-item:active {
    transform: scale(0.94);
}

.mc-bottomnav-item.is-active {
    color: var(--mc-accent);
}

.mc-bottomnav-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    transition: transform 0.2s ease;
}

.mc-bottomnav-item.is-active .mc-bottomnav-icon {
    transform: translateY(-1px) scale(1.08);
}

.mc-bottomnav-label {
    font-size: 11px;
    line-height: 1;
}
</style>
