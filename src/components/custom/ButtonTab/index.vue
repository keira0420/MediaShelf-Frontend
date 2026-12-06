<template>
    <div
        :class="[closable ? 'pr-6px' : 'pr-14px', { 'is-active': isActive, 'is-hover': isHover }]"
        class="mc-button-tab relative flex-center h-30px pl-14px border-1px rounded-2px cursor-pointer"
        @mouseenter="setTrue"
        @mouseleave="setFalse"
    >
        <span class="whitespace-nowrap">
            <slot></slot>
        </span>
        <div v-if="closable" class="pl-10px">
            <icon-close :is-active="isIconActive" @click="handleClose" />
        </div>
    </div>
</template>

<script lang="ts" setup>
import { computed } from "vue";
import { useBoolean } from "@/hooks";
import IconClose from "../IconClose/index.vue";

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

const props = withDefaults(defineProps<Props>(), {
    isActive: false,
    closable: true
});

const emit = defineEmits<Emits>();

const { bool: isHover, setTrue, setFalse } = useBoolean();

const isIconActive = computed(() => props.isActive || isHover.value);

function handleClose(e: MouseEvent) {
    e.stopPropagation();
    emit("close");
}
</script>
<style scoped>
.mc-button-tab {
    border-color: var(--mc-border);
    color: var(--mc-text-secondary);
    font-weight: 400;
    transition: background 0.2s ease, color 0.2s ease, border-color 0.2s ease, font-weight 0.2s ease;
}

.mc-button-tab.is-hover {
    background: var(--mc-tab-hover-bg);
    border-color: var(--mc-border-strong);
    color: var(--mc-text);
}

.mc-button-tab.is-active {
    background: var(--mc-tab-active-bg);
    border-color: var(--mc-border-strong);
    color: var(--mc-text);
    font-weight: 600;
}
</style>
