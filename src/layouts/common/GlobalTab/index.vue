<template>
    <div :style="{ height: theme.tab.height + 'px' }" class="mc-tab">
        <div ref="bsWrapper" class="mc-tab-scroll">
            <better-scroll ref="bsScroll" :options="{ scrollX: true, scrollY: false, click: canClick }">
                <tab-detail @scroll="handleScroll" />
            </better-scroll>
        </div>
    </div>
</template>

<script lang="ts" setup>
import { ref, watch } from "vue";
import { useRoute } from "vue-router";
import { useElementBounding } from "@vueuse/core";
import { BetterScroll } from "@/components";
import { useTabStore, useThemeStore } from "@/store";
import { useDeviceInfo } from "@/composables";
import type { ExposeBetterScroll } from "@/interface";
import { TabDetail } from "./components";

const route = useRoute();
const theme = useThemeStore();
const tab = useTabStore();
const deviceInfo = useDeviceInfo();

const bsWrapper = ref<HTMLElement>();
const { width: bsWrapperWidth, left: bsWrapperLeft } = useElementBounding(bsWrapper);

const bsScroll = ref<ExposeBetterScroll>();

const canClick = Boolean(deviceInfo.device.type);

function handleScroll(clientX: number) {
    const currentX = clientX - bsWrapperLeft.value;
    const deltaX = currentX - bsWrapperWidth.value / 2;
    if (bsScroll.value) {
        const { maxScrollX, x: leftX } = bsScroll.value.instance;
        const rightX = maxScrollX - leftX;
        const update = deltaX > 0 ? Math.max(-deltaX, rightX) : Math.min(-deltaX, -leftX);
        bsScroll.value?.instance.scrollBy(update, 0, 300);
    }
}

function init() {
    tab.iniTabStore(route);
}

watch(
    () => route.path,
    () => {
        tab.addTab(route);
        tab.setActiveTab(route.path);
    }
);

init();
</script>

<style scoped>
.mc-tab {
    display: flex;
    align-items: center;
    width: 100%;
    height: 100%;
    padding: 0 12px;
    box-sizing: border-box;
    background: var(--mc-tab-bg);
    backdrop-filter: blur(var(--mc-blur));
    -webkit-backdrop-filter: blur(var(--mc-blur));
    border-bottom: 1px solid var(--mc-border);
    color: var(--mc-text);
    transition: background 0.3s ease, border-color 0.3s ease;
}

.mc-tab-scroll {
    flex: 1 1 auto;
    min-width: 0;
    height: 100%;
    overflow: hidden;
}
</style>
