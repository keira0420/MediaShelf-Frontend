<template>
    <div
        :class="{ 'z-10': isActive, 'z-9': isHover, 'is-active': isActive, 'is-hover': isHover }"
        class="mc-chrome-tab relative flex-y-center h-34px px-24px -mr-18px cursor-pointer"
        @mouseenter="setTrue"
        @mouseleave="setFalse"
    >
        <div class="absolute-lb wh-full overflow-hidden">
            <svg-radius-bg :is-active="isActive" :is-hover="isHover" class="wh-full" />
        </div>
        <span class="mc-chrome-tab-label relative whitespace-nowrap z-2">
            <slot></slot>
        </span>
        <div v-if="closable" class="pl-18px">
            <icon-close :is-active="isActive" @click="handleClose" />
        </div>
        <n-divider v-if="!isHover && !isActive" :vertical="true" class="mc-chrome-tab-divider absolute right-0 z-2" />
    </div>
</template>

<script lang="ts" setup>
import { useBoolean } from "@/hooks";
import IconClose from "../IconClose/index.vue";
import { SvgRadiusBg } from "./components";

interface Props {
    /** 激活状态 */
    isActive?: boolean;
    /** 是否显示关闭图标 */
    closable?: boolean;
}

interface Emits {
    /** 点击关闭图标 */
    (e: "close"): void;
}

withDefaults(defineProps<Props>(), {
    isActive: false,
    closable: true
});

const emit = defineEmits<Emits>();

const { bool: isHover, setTrue, setFalse } = useBoolean();

function handleClose(e: MouseEvent) {
    e.stopPropagation();
    emit("close");
}
</script>
<style scoped>
.mc-chrome-tab-label {
    color: var(--mc-text-secondary);
    font-weight: 400;
    transition: color 0.2s ease, font-weight 0.2s ease;
}

.mc-chrome-tab.is-hover .mc-chrome-tab-label {
    color: var(--mc-text);
}

.mc-chrome-tab.is-active .mc-chrome-tab-label {
    color: var(--mc-text);
    font-weight: 600;
}

.mc-chrome-tab-divider {
    --n-color: var(--mc-border) !important;
}
</style>
