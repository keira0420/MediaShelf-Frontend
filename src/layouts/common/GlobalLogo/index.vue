<template>
    <router-link :to="routeHomePath" class="flex-center w-full gap-8px nowrap-hidden">
        <div
            v-show="!showTitle"
            class="transition duration-300 ease-in-out"
        >
            <Icon class="text-26px text-primary" icon="material-symbols:movie-outline-rounded" />
        </div>
        <div
            v-show="showTitle"
            class="text-2xl font-bold italic text-primary transition duration-300 ease-in-out"
        >
            <span class="underline decoration-teal-500 decoration-4">拾藏</span> MediaShelf
        </div>
    </router-link>
</template>

<script lang="ts" setup>
import { routePath } from "@/router";
import { Icon } from "@iconify/vue";

interface Props {
    /** 显示名字 */
    showTitle: boolean;
}

defineProps<Props>();

const routeHomePath = routePath("root");
</script>
<style scoped></style>
