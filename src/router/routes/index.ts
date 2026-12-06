export const sidebarRoutes: AuthRoute.Route[] = [
    {
        name: "home",
        path: "/home",
        component: "self",
        meta: {
            title: "首页",
            icon: "material-symbols:home-rounded",
            requiresAuth: true,
            singleLayout: "basic"
        }
    },
    {
        name: "book",
        path: "/book",
        component: "self",
        meta: {
            title: "书籍",
            icon: "material-symbols:book-2",
            requiresAuth: true,
            singleLayout: "basic"
        }
    },
    {
        name: "movie",
        path: "/movie",
        component: "self",
        meta: {
            title: "电影",
            icon: "material-symbols:movie",
            requiresAuth: true,
            singleLayout: "basic"
        }
    },
    {
        name: "series",
        path: "/series",
        component: "self",
        meta: {
            title: "剧集",
            icon: "material-symbols:tv-gen-outline-rounded",
            requiresAuth: true,
            singleLayout: "basic"
        }
    },
    {
        name: "music",
        path: "/music",
        component: "self",
        meta: {
            title: "音乐",
            icon: "material-symbols:library-music-rounded",
            requiresAuth: true,
            singleLayout: "basic",
            hideFooter: true
        }
    },
    {
        name: "picture",
        path: "/picture",
        component: "self",
        meta: {
            title: "照片",
            icon: "material-symbols:photo-library-rounded",
            requiresAuth: true,
            singleLayout: "basic",
            hideFooter: true
        }
    },
    {
        name: "movie-detail",
        path: "/movie-detail/:id",
        component: "self",
        meta: {
            title: "电影详情",
            icon: "material-symbols:movie",
            requiresAuth: true,
            singleLayout: "basic",
            hide: true,
            hideFooter: true
        }
    },
    {
        name: "series-detail",
        path: "/series-detail/:id",
        component: "self",
        meta: {
            title: "剧集详情",
            icon: "material-symbols:tv-gen-outline-rounded",
            requiresAuth: true,
            singleLayout: "basic",
            hide: true,
            hideFooter: true
        }
    },
    {
        name: "movie-play",
        path: "/movie-play/:movieId/:movieFileId",
        component: "self",
        meta: {
            title: "电影播放",
            icon: "material-symbols:movie",
            requiresAuth: true,
            singleLayout: "basic",
            hide: true,
            hideContentPadding: true,
            hideFooter: true
        }
    },
    {
        name: "series-play",
        path: "/series-play/:seriesId/:seriesEpisodeFileId",
        component: "self",
        meta: {
            title: "剧集播放",
            icon: "material-symbols:tv-gen-outline-rounded",
            requiresAuth: true,
            singleLayout: "basic",
            hide: true,
            hideContentPadding: true,
            hideFooter: true
        }
    },
    {
        name: "book-detail",
        path: "/book-detail/:id/:type",
        component: "self",
        meta: {
            title: "书籍详细",
            icon: "material-symbols:book-2",
            requiresAuth: true,
            singleLayout: "basic",
            hide: true,
        }
    },
    {
        name: "config",
        path: "/config",
        component: "self",
        meta: {
            title: "管理",
            icon: "material-symbols:settings-account-box-outline-sharp",
            requiresAuth: true,
            singleLayout: "basic"
        }
    }
];

/** 固定的路由 */
export const constantRoutes: AuthRoute.Route[] = [
    {
name: "root",
        path: "/",
        redirect: "/home",
        meta: {
            title: "Media-Center"
        }
    },
    {
        name: "login",
        path: "/login",
        component: "self",
        meta: {
            title: "登录"
        }
    },
    {
        name: "register",
        path: "/register",
        component: "self",
        meta: {
            title: "注册"
        }
    },
    {
        name: "no-permission",
        path: "/no-permission",
        component: "self",
        meta: {
            title: "无权限",
            singleLayout: "blank"
        }
    },
    {
        name: "not-found",
        path: "/not-found",
        component: "self",
        meta: {
            title: "未找到",
            singleLayout: "blank"
        }
    },
    {
        name: "service-error",
        path: "/service-error",
        component: "self",
        meta: {
            title: "服务器错误",
            singleLayout: "blank"
        }
    },
    // 匹配无效路径的路由
    {
        name: "not-found-page",
        path: "/:pathMatch(.*)*",
        component: "blank",
        meta: {
            title: "未找到!",
            singleLayout: "blank"
        }
    },
    ...sidebarRoutes
];

/** 路由名称 */
export const routeName = (key: AuthRoute.RouteKey) => key;

/** 路由路径 */
export function routePath(key: Exclude<AuthRoute.RouteKey, "not-found-page">): AuthRoute.RoutePath {
    const rootPath: AuthRoute.RoutePath = "/";
    if (key === "root") return rootPath;
    const splitMark: AuthRoute.RouteSplitMark = "_";
    const pathSplitMark = "/";
    const path = key.split(splitMark).join(pathSplitMark);
    return (pathSplitMark + path) as AuthRoute.RoutePath;
}
