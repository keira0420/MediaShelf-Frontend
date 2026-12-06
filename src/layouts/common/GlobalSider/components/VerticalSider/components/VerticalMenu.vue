<template>
    <n-scrollbar class="mc-vertical-menu">
        <n-menu
            class="mc-menu"
            :indent="18"
            :options="routeStore.menus"
            :value="activeKey"
            @update:value="handleUpdateMenu"
        />
    </n-scrollbar>
</template>

<script lang="ts" setup>
import {computed} from "vue";
import {useRoute} from "vue-router";
import type {MenuOption} from "naive-ui";
import {useRouteStore} from "@/store";
import {useRouterPush} from "@/composables";
import type {GlobalMenuOption} from "@/interface";

const route = useRoute();
const routeStore = useRouteStore();
const {routerPush} = useRouterPush();

const activeKey = computed(() => route.name as string);

function handleUpdateMenu(_key: string, item: MenuOption) {
    const menuItem = item as GlobalMenuOption;
    routerPush(menuItem.routePath);
}
</script>

<style scoped>
.mc-vertical-menu {
    width: 100%;
    height: 100%;
    padding: 8px 10px;
    box-sizing: border-box;
}

.mc-vertical-menu :deep(.mc-menu) {
    --n-border-radius: 10px !important;
    --n-item-color-hover: var(--mc-card-bg-hover) !important;
    --n-item-color-active: var(--mc-accent-soft) !important;
    --n-item-color-active-hover: var(--mc-card-bg-hover) !important;
    --n-item-color-active-collapsed: var(--mc-accent-soft) !important;
    --n-item-text-color: var(--mc-text-secondary) !important;
    --n-item-text-color-hover: var(--mc-text) !important;
    --n-item-text-color-active: var(--mc-text) !important;
    --n-item-text-color-active-hover: var(--mc-text) !important;
    --n-item-icon-color: var(--mc-text-muted) !important;
    --n-item-icon-color-hover: var(--mc-accent) !important;
    --n-item-icon-color-active: var(--mc-accent) !important;
    --n-item-icon-color-active-hover: var(--mc-accent) !important;
    --n-arrow-color: var(--mc-text-muted) !important;
    --n-arrow-color-hover: var(--mc-text-secondary) !important;
    --n-arrow-color-active: var(--mc-accent) !important;
    background: transparent !important;
    box-sizing: border-box;
    padding: 2px;
}

.mc-vertical-menu :deep(.mc-menu .n-menu-item-content) {
    position: relative;
    margin: 3px 0;
    border-radius: 10px;
    transform-origin: center;
    transition: transform 0.2s ease, box-shadow 0.2s ease;
}

.mc-vertical-menu :deep(.mc-menu .n-menu-item-content:hover) {
    transform: scale(1.01);
    box-shadow: var(--mc-shadow) !important;
    z-index: 10;
}

.mc-vertical-menu :deep(.mc-menu .n-menu-item:has(.n-menu-item-content:hover)),
.mc-vertical-menu :deep(.mc-menu .n-menu-item:has(.n-menu-item-content--selected)) {
    z-index: 10;
}

.mc-vertical-menu :deep(.mc-menu .n-menu-item-content::before) {
    left: 0 !important;
    right: 0 !important;
    border: 1px solid transparent;
    border-radius: 10px !important;
    box-sizing: border-box;
    box-shadow: none;
    transition: background-color 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
}

.mc-vertical-menu :deep(.mc-menu .n-menu-item-content:hover::before) {
    background-color: var(--mc-card-bg-hover) !important;
    border-color: var(--mc-border-active) !important;
    box-shadow: var(--mc-shadow) !important;
}

.mc-vertical-menu :deep(.mc-menu .n-menu-item-content:hover .n-menu-item-content__icon),
.mc-vertical-menu :deep(.mc-menu .n-menu-item-content:hover .n-menu-item-content-header) {
    color: var(--mc-accent) !important;
}

.mc-vertical-menu :deep(.mc-menu .n-menu-item-content.n-menu-item-content--selected) {
    box-shadow: var(--mc-highlight), 0 8px 22px rgba(2, 132, 199, 0.12) !important;
}

.mc-vertical-menu :deep(.mc-menu .n-menu-item-content.n-menu-item-content--selected::before) {
    background-color: var(--mc-accent-soft) !important;
    border-color: var(--mc-border-active) !important;
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.45) !important;
}

.mc-vertical-menu :deep(.mc-menu .n-menu-item-content.n-menu-item-content--selected:hover::before) {
    background-color: var(--mc-accent-soft) !important;
    border-color: var(--mc-border-active) !important;
    box-shadow: var(--mc-shadow) !important;
}

.mc-vertical-menu :deep(.mc-menu .n-menu-item-content.n-menu-item-content--selected .n-menu-item-content__icon),
.mc-vertical-menu :deep(.mc-menu .n-menu-item-content.n-menu-item-content--selected .n-menu-item-content-header) {
    color: var(--mc-accent) !important;
}

.mc-vertical-menu :deep(.mc-menu .n-menu-item-content:active) {
    transform: scale(0.998);
}
</style>

<style>
.mc-menu.n-menu .n-menu-item-content {
    position: relative;
    margin: 3px 0;
    border-radius: 10px;
    transform-origin: center;
    transition: transform 0.2s ease, box-shadow 0.2s ease;
}

.mc-menu.n-menu {
    box-sizing: border-box;
    padding: 2px;
}

.mc-menu.n-menu .n-menu-item-content::before {
    left: 0 !important;
    right: 0 !important;
    border: 1px solid transparent !important;
    border-radius: 10px !important;
    box-sizing: border-box;
    transition: background-color 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
}

.mc-menu.n-menu .n-menu-item-content:hover {
    transform: scale(1.01);
    box-shadow: var(--mc-shadow) !important;
    z-index: 10;
}

.mc-menu.n-menu .n-menu-item:has(.n-menu-item-content:hover),
.mc-menu.n-menu .n-menu-item:has(.n-menu-item-content--selected) {
    z-index: 10;
}

.mc-menu.n-menu .n-menu-item-content:hover::before {
    background-color: var(--mc-card-bg-hover) !important;
    border-color: var(--mc-border-active) !important;
}

.mc-menu.n-menu .n-menu-item-content.n-menu-item-content--selected {
    box-shadow: var(--mc-highlight), 0 8px 22px rgba(2, 132, 199, 0.12) !important;
}

.mc-menu.n-menu .n-menu-item-content.n-menu-item-content--selected::before {
    background-color: var(--mc-accent-soft) !important;
    border-color: var(--mc-border-active) !important;
}

.mc-menu.n-menu .n-menu-item-content.n-menu-item-content--selected:hover::before {
    background-color: var(--mc-accent-soft) !important;
}

.mc-menu.n-menu .n-menu-item-content:hover .n-menu-item-content__icon,
.mc-menu.n-menu .n-menu-item-content:hover .n-menu-item-content-header,
.mc-menu.n-menu .n-menu-item-content.n-menu-item-content--selected .n-menu-item-content__icon,
.mc-menu.n-menu .n-menu-item-content.n-menu-item-content--selected .n-menu-item-content-header {
    color: var(--mc-accent) !important;
}
</style>
