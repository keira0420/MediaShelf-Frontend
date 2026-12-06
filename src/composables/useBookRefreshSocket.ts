import { onMounted, onBeforeUnmount } from 'vue'
import { useNotification } from 'naive-ui'

let socket: WebSocket | null = null;

export function useBookRefreshSocket() {
    const notification = useNotification();

    onMounted(() => {
        if (socket) return; // 避免重复连接

        const httpBase = import.meta.env.VITE_APP_INTERFACE_URL;
        const wsBase = httpBase.replace(/^http/, 'ws');
        socket = new WebSocket(`${wsBase}/ws/book-refresh`);

        socket.onmessage = (event) => {
            const status = event.data;
            notification.destroyAll();

            if (status === "refreshing") {
                notification.create({
                    title: "正在更新数据库",
                    content: "请稍候，正在同步中...",
                    type: "info",
                    duration: 0,
                    closable: false
                });
            } else if (status === "success") {
                notification.create({
                    title: "更新成功",
                    content: "数据库更新完成",
                    type: "success"
                });
            } else if (status === "error") {
                notification.create({
                    title: "更新失败",
                    content: "数据库更新失败，请稍后重试",
                    type: "error"
                });
            }
        };
    });

    onBeforeUnmount(() => {
        socket?.close();
        socket = null;
    });
}