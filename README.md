# 拾藏 MediaShelf 前端

拾藏是面向个人媒体库的 Vue 界面。页面覆盖书籍阅读、照片检索、电影与剧集播放、音乐和媒体目录管理。

维护者 [keira0420](https://github.com/keira0420)

## 本地开发

1. 执行 `npm ci` 安装依赖。
2. 在本地环境配置文件中把 `VITE_APP_INTERFACE_URL` 指向拾藏后端网关。
3. 执行 `npm run dev` 启动前端，或执行 `npm run build` 生成静态文件。

`src/views` 组织页面，`src/apis` 封装后端访问，`src/composables` 存放生成状态订阅等可复用逻辑。
