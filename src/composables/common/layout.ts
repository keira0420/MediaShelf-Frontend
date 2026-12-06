import { computed, watch } from "vue";
import { useThemeStore } from "@/store";
import { useWindowSize } from "@vueuse/core";

/** 响应式基础布局：桌面(≥1024) 侧边栏+(顶部+content)；手机(<1024) 顶部+content+底部菜单 */
export function useBasicLayout() {
    const theme = useThemeStore();
    const { width } = useWindowSize();

    const MOBILE_BREAKPOINT = 1024;

    const isMobile = computed(() => width.value < MOBILE_BREAKPOINT);

    // 屏宽变化时无需切换布局模式（仅由 isMobile 驱动 CSS），保留 watch 以兼容旧调用
    watch(width, () => {}, { immediate: true });

    const siderWidth = computed(() => theme.sider.width);

    return {
        isMobile,
        siderWidth
    };
}
