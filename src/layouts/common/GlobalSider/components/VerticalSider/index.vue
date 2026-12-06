<template>
    <div class="mc-sider">
        <GlobalLogo :show-title="true" :style="{ height: theme.header.height + 'px' }" class="mc-sider-logo" />
        <div class="mc-sider-menu">
            <VerticalMenu />
        </div>
    </div>
</template>

<script lang="ts" setup>
import { useThemeStore } from "@/store";
import { GlobalLogo } from "@/layouts/common";
import { VerticalMenu } from "./components";

const theme = useThemeStore();
</script>

<style scoped>
.mc-sider {
    position: relative;
    isolation: isolate;
    display: flex;
    flex-direction: column;
    width: 100%;
    height: 100%;
    background: var(--mc-sider-bg);
    backdrop-filter: blur(var(--mc-blur));
    -webkit-backdrop-filter: blur(var(--mc-blur));
    border-right: 1px solid var(--mc-border);
    box-shadow: var(--mc-highlight), var(--mc-shadow-sider);
    color: var(--mc-text);
    overflow: hidden;
    transition: background 0.3s ease, border-color 0.3s ease, box-shadow 0.3s ease;
}

.mc-sider::before {
    position: absolute;
    inset: 0;
    z-index: 0;
    content: "";
    pointer-events: none;
    background: linear-gradient(90deg, var(--mc-highlight), transparent 72%);
    opacity: 0.55;
}

.mc-sider > * {
    position: relative;
    z-index: 1;
}

.mc-sider-logo {
    flex: 0 0 auto;
    box-shadow: var(--mc-highlight);
}

.mc-sider-menu {
    flex: 1 1 auto;
    min-height: 0;
    overflow: hidden;
    padding: 8px 10px;
}
</style>
