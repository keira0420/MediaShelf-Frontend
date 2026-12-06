<template>
    <div class="mc-header" :class="{ 'mc-header--mobile': isMobile }">
        <div class="mc-header-left">
            <GlobalBreadcrumb v-if="theme.header.crumb.visible" class="mc-header-crumb" />
            <div v-else class="mc-header-placeholder" />
        </div>

        <div class="mc-header-right">
            <n-tooltip placement="bottom">
                <template #trigger>
                    <button type="button" class="mc-header-btn" @click="goHome">
                        <Icon icon="material-symbols:home-rounded" :width="20" :height="20" />
                    </button>
                </template>
                主页
            </n-tooltip>

            <n-tooltip placement="bottom">
                <template #trigger>
                    <button type="button" class="mc-header-btn" @click="toggleDark">
                        <Icon
                            :icon="theme.darkMode ? 'mdi:moon-waning-crescent' : 'mdi:white-balance-sunny'"
                            :width="20"
                            :height="20"
                        />
                    </button>
                </template>
                主题模式
            </n-tooltip>

            <n-tooltip v-if="theme.showReload" placement="bottom">
                <template #trigger>
                    <button type="button" class="mc-header-btn" @click="handleRefresh">
                        <Icon icon="mdi:refresh" :width="20" :height="20" :class="{ 'animate-spin': loading }" />
                    </button>
                </template>
                重新加载
            </n-tooltip>

            <n-tooltip placement="bottom">
                <template #trigger>
                    <button
                        type="button"
                        class="mc-header-btn"
                        @click="showExitModal = true"
                    >
                        <Icon icon="ri:logout-box-r-line" :width="20" :height="20" />
                    </button>
                </template>
                退出
            </n-tooltip>
        </div>
    </div>

    <n-modal v-model:show="showExitModal">
        <div class="mc-exit-card mc-glass">
            <div class="mc-exit-title">提示</div>
            <div class="mc-exit-body">即将退出登录，是否继续？</div>
            <div class="mc-exit-actions">
                <n-button @click="showExitModal = false">返回</n-button>
                <n-button type="primary" @click="ExitLogin">确认</n-button>
            </div>
        </div>
    </n-modal>
</template>

<script lang="ts" setup>
import { ref } from "vue";
import { Icon } from "@iconify/vue";
import { useAppStore, useThemeStore } from "@/store";
import { useRouterPush } from "@/composables";
import { useLoading } from "@/hooks";
import { storage } from "@/utils";
import { EnumStorageKey } from "@/enum";
import { GlobalBreadcrumb } from "./components";

defineProps<{
    isMobile?: boolean;
}>();

const theme = useThemeStore();
const app = useAppStore();
const { routerPush } = useRouterPush();
const { loading, startLoading, endLoading } = useLoading();
const showExitModal = ref(false);

function toggleDark(): void {
    theme.setDarkMode(!theme.darkMode);
}

function handleRefresh(): void {
    startLoading();
    app.reloadPage();
    setTimeout(() => {
        endLoading();
    }, 1000);
}

function goHome(): void {
    routerPush({ name: "home" });
}

function ExitLogin(): void {
    storage.remove(EnumStorageKey["token"]);
    routerPush({ name: "login" });
}
</script>

<style scoped>
.mc-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
    height: 100%;
    padding: 0 16px;
    box-sizing: border-box;
    background: var(--mc-header-bg);
    backdrop-filter: blur(var(--mc-blur));
    -webkit-backdrop-filter: blur(var(--mc-blur));
    box-shadow: var(--mc-highlight);
    color: var(--mc-text);
    transition: background 0.3s ease, border-color 0.3s ease;
}

.mc-header-left,
.mc-header-right {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
}

.mc-header-left {
    flex: 1 1 auto;
    overflow: hidden;
}

.mc-header-right {
    flex: 0 0 auto;
}

.mc-header-crumb {
    color: var(--mc-text);
}

.mc-header-placeholder {
    flex: 1 1 auto;
}

.mc-header-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    border-radius: 10px;
    border: none;
    background: transparent;
    color: var(--mc-text-secondary);
    cursor: pointer;
    transition: background 0.2s ease, color 0.2s ease, transform 0.2s ease;
}

.mc-header-btn:hover {
    color: var(--mc-accent);
    background: var(--mc-accent-soft);
}

.mc-header-btn:active {
    transform: scale(0.94);
}

.mc-exit-card {
    width: min(360px, 92vw);
    padding: 22px 24px;
    border-radius: var(--mc-radius);
}

.mc-exit-title {
    font-size: 16px;
    font-weight: 600;
    color: var(--mc-text);
}

.mc-exit-body {
    margin-top: 14px;
    color: var(--mc-text-secondary);
}

.mc-exit-actions {
    margin-top: 22px;
    display: flex;
    justify-content: flex-end;
    gap: 12px;
}
</style>

<style>
.mc-exit-card {
    position: relative;
    border: 1px solid var(--mc-border-strong);
    box-shadow:
        var(--mc-highlight),
        inset 0 0 60px rgba(56, 189, 248, 0.03),
        0 24px 80px rgba(0, 0, 0, 0.42);
}

.mc-exit-card::before {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background: radial-gradient(circle at 30% 10%, var(--mc-accent-soft), transparent 50%);
    content: "";
    pointer-events: none;
}

.mc-exit-card > * {
    position: relative;
    z-index: 1;
}

.mc-exit-card .n-button {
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

.mc-exit-card .n-button--primary-type {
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

.mc-exit-card .n-button:hover:not(.n-button--disabled) {
    transform: translateY(-1px);
}

.mc-exit-card .n-button:active:not(.n-button--disabled) {
    transform: translateY(0) scale(0.98);
}
</style>
