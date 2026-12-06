import { EnumThemeAnimateMode, EnumThemeTabMode } from "@/enum";
import type { ThemeSetting } from "@/interface";
import jsonSetting from "./theme.json";

const defaultThemeSetting: ThemeSetting = {
    darkMode: false,
    themeColor: "#38bdf8",
    otherColor: {
        info: "#0ea5e9",
        success: "#52c41a",
        warning: "#faad14",
        error: "#f5222d"
    },
    isCustomizeInfoColor: false,
    fixedHeaderAndTab: true,
    showReload: true,
    header: {
        height: 56,
        crumb: {
            visible: true,
            showIcon: true
        }
    },
    tab: {
        visible: true,
        height: 44,
        mode: "chrome",
        modeList: [
            { value: "chrome", label: EnumThemeTabMode.chrome },
            { value: "button", label: EnumThemeTabMode.button }
        ],
        isCache: true
    },
    sider: {
        width: 200
    },
    page: {
        animate: true,
        animateMode: "fade-slide",
        animateModeList: [
            { value: "fade-slide", label: EnumThemeAnimateMode["fade-slide"] },
            { value: "fade", label: EnumThemeAnimateMode.fade },
            { value: "fade-bottom", label: EnumThemeAnimateMode["fade-bottom"] },
            { value: "fade-scale", label: EnumThemeAnimateMode["fade-scale"] },
            { value: "zoom-fade", label: EnumThemeAnimateMode["zoom-fade"] },
            { value: "zoom-out", label: EnumThemeAnimateMode["zoom-out"] }
        ]
    }
};

export const themeSetting = (jsonSetting as ThemeSetting) || defaultThemeSetting;
