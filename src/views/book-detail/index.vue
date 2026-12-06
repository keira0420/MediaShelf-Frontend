<template>
    <div class="book-detail-page h-full flex flex-col">
        <PdfViewer v-bind:book-id="bookId" v-if="fileType === 'pdf'">

        </PdfViewer>
        <TxtViewer v-bind:book-id="bookId" v-if="fileType === 'txt'">

        </TxtViewer>
        <EpubViewer v-bind:book-id="bookId" v-if="fileType === 'epub'">

        </EpubViewer>
        <n-empty v-if="fileType !== 'pdf' && fileType !== 'txt' && fileType !== 'epub'" description="暂不支持该格式" />
    </div>
</template>

<script lang="ts" setup>
import "@sunsetglow/vue-pdf-viewer/dist/style.css";
import {computed} from "vue";
import {useRoute} from "vue-router";
import PdfViewer from "@/views/book-detail/components/PdfViewer.vue";
import TxtViewer from "@/views/book-detail/components/TxtViewer.vue"; // ① 引入 useRoute
import EpubViewer from "@/views/book-detail/components/EpubViewer.vue";

const route = useRoute(); // ② 获取当前路由信息
const bookId = computed<string>(() => {
    const idParam = Array.isArray(route.params.id) ? route.params.id[0] : route.params.id;
    return String(idParam ?? "");
});
const fileType = computed<string>(() => {
    const typeParam = Array.isArray(route.params.type) ? route.params.type[0] : route.params.type;
    return String(typeParam ?? "").toLowerCase();
});

</script>

<style scoped>
.book-detail-page {
    position: relative;
    min-height: 0;
}
</style>
