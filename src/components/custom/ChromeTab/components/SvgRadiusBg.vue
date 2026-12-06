<template>
    <svg :style="{ opacity: currentOpacity }">
        <defs>
            <symbol id="geometry-left" viewBox="0 0 214 36">
                <path d="M17 0h197v36H0v-2c4.5 0 9-3.5 9-8V8c0-4.5 3.5-8 8-8z"></path>
            </symbol>
            <symbol id="geometry-right" viewBox="0 0 214 36">
                <use xlink:href="#geometry-left"></use>
            </symbol>
            <clipPath>
                <rect height="100%" width="100%" x="0"></rect>
            </clipPath>
        </defs>
        <svg height="100%" width="52%">
            <use
                class="mc-tab-svg-tint"
                height="36"
                width="214"
                xlink:href="#geometry-left"
            ></use>
        </svg>
        <g transform="scale(-1, 1)">
            <svg height="100%" width="52%" x="-100%" y="0">
                <use
                    class="mc-tab-svg-tint"
                    height="36"
                    width="214"
                    xlink:href="#geometry-right"
                ></use>
            </svg>
        </g>
    </svg>
</template>

<script lang="ts" setup>
import { computed } from "vue";

interface Props {
    /** 激活状态 */
    isActive?: boolean;
    /** 鼠标悬浮状态 */
    isHover?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
    isActive: false,
    isHover: false
});

const currentOpacity = computed(() => {
    if (props.isActive) return "var(--mc-tab-active-opacity)";
    if (props.isHover) return "var(--mc-tab-hover-opacity)";
    return 0;
});
</script>
<style scoped>
.mc-tab-svg-tint {
    fill: var(--mc-tab-tint);
}
</style>
