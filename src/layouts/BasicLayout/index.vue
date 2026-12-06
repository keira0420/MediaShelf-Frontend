<template>
    <div class="mc-layout" :class="{ 'mc-layout--mobile': isMobile }">
        <aside v-if="!isMobile" class="mc-layout-sider" :style="{ width: siderWidth + 'px' }">
            <GlobalSider />
        </aside>

        <section class="mc-layout-main">
            <header class="mc-layout-header" :style="{ height: theme.header.height + 'px' }">
                <GlobalHeader :is-mobile="isMobile" />
            </header>

            <div v-if="!isMobile && theme.tab.visible" class="mc-layout-tab" :style="{ height: theme.tab.height + 'px' }">
                <GlobalTab />
            </div>

            <main class="mc-layout-content">
                <GlobalContent />
            </main>

            <nav v-if="isMobile" class="mc-layout-bottomnav">
                <GlobalBottomNav />
            </nav>
        </section>
    </div>
</template>

<script lang="ts" setup>
import { useThemeStore } from "@/store";
import { useBasicLayout } from "@/composables";
import { GlobalContent, GlobalHeader, GlobalSider, GlobalTab, GlobalBottomNav } from "../common";

const theme = useThemeStore();
const { isMobile, siderWidth } = useBasicLayout();
</script>

<style scoped>
.mc-layout {
    display: flex;
    width: 100%;
    height: 100%;
    background: var(--mc-page-bg);
    color: var(--mc-text);
    overflow: hidden;
}

.mc-layout-sider {
    position: relative;
    z-index: 2;
    flex: 0 0 auto;
    height: 100%;
    box-shadow: var(--mc-shadow-sider);
}

.mc-layout-main {
    position: relative;
    z-index: 1;
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
    min-width: 0;
    height: 100%;
}

.mc-layout-header {
    flex: 0 0 auto;
}

.mc-layout-tab {
    position: relative;
    z-index: 2;
    flex: 0 0 auto;
    box-shadow: var(--mc-shadow-tab);
}

.mc-layout-content {
    flex: 1 1 auto;
    min-height: 0;
    overflow: auto;
}

.mc-layout-bottomnav {
    flex: 0 0 auto;
}

/* 手机端：纵向布局 */
.mc-layout--mobile {
    flex-direction: column;
}

.mc-layout--mobile .mc-layout-main {
    height: 100%;
}
</style>
