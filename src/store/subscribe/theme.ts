import {onUnmounted, watch} from 'vue';
import {useOsTheme} from 'naive-ui';
import {setThemeColor} from '@/utils';
import {useThemeStore} from "@/store";

/** 订阅theme store */
export default function subscribeThemeStore() {
    const theme = useThemeStore();
    const osTheme = useOsTheme();
    const {addDarkClass, removeDarkClass} = handleWindicssDarkMode();

    const stopThemeColor = watch(
        () => theme.themeColor,
        newValue => {
            setThemeColor(newValue);
        },
        {immediate: true}
    );

    // 监听暗黑模式
    const stopDarkMode = watch(
        () => theme.darkMode,
        newValue => {
            if (newValue) {
                addDarkClass();
            } else {
                removeDarkClass();
            }
        },
        {immediate: true}
    );

    // 监听操作系统主题模式
    const stopOsTheme = watch(
        osTheme,
        newValue => {
            const isDark = newValue === 'dark';
            theme.setDarkMode(isDark);
        },
        {immediate: true}
    );

    onUnmounted(() => {
        stopThemeColor();
        stopDarkMode();
        stopOsTheme();
    });
}

/** windicss 暗黑模式 */
function handleWindicssDarkMode() {
    const DARK_CLASS = 'dark';

    function addDarkClass() {
        document.documentElement.classList.add(DARK_CLASS);
    }

    function removeDarkClass() {
        document.documentElement.classList.remove(DARK_CLASS);
    }

    return {
        addDarkClass,
        removeDarkClass
    };
}
