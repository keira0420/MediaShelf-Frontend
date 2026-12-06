import { createApp } from "vue";
import { setupAssets, setupNaiveUI } from "@/plugins";
import { setupRouter } from "@/router";
import { setupStore } from "@/store";
import App from "./App.vue";
import VuePdfViewer from "@sunsetglow/vue-pdf-viewer";

async function setupApp() {
    setupAssets();
    const app = createApp(App);
    setupStore(app);
    setupNaiveUI(app);

    // 注册 VuePdfViewer 组件
    app.use(VuePdfViewer);

    await setupRouter(app);
    app.mount("#app");
}

setupApp().then(() => {
    console.log("Vue 应用启动成功");
});
