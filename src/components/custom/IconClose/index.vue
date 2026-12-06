<template>
    <div
        :class="{ 'is-active': isActive }"
        class="mc-icon-close relative flex-center w-18px h-18px text-14px"
        @mouseenter="setTrue"
        @mouseleave="setFalse"
    >
        <transition name="fade">
            <icon-mdi:close-circle v-if="isHover" key="hover" class="absolute" />
            <icon-mdi:close v-else key="unhover" class="absolute" />
        </transition>
    </div>
</template>

<script lang="ts" setup>
import { useBoolean } from "@/hooks";

interface Props {
    /** 激活状态 */
    isActive?: boolean;
}

withDefaults(defineProps<Props>(), {
    isActive: false
});

const { bool: isHover, setTrue, setFalse } = useBoolean();
</script>
<style scoped>
.mc-icon-close {
    color: var(--mc-text-muted);
    transition: color 0.2s ease;
}

.mc-icon-close:hover,
.mc-icon-close.is-active {
    color: var(--mc-text);
}
</style>
