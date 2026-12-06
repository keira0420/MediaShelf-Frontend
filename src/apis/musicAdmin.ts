import http from "@/utils/http";

function updateMusicConfigApi(params: any): any {
    return http.patch("/music/admin/config", params);
}

function listMusicConfigApi(): any {
    return http.get("/music/admin/config", null);
}

function listMusicTypeApi(): any {
    return http.get("/music/admin/design/music-type", null);
}

function refreshMusicDatabaseApi(): any {
    return http.post("/music/admin/refresh-database", null);
}

function syncAllQqMusicApi(): any {
    return http.post("/music/admin/music/qq-sync", null);
}

function syncQqMusicApi(trackId: number): any {
    return http.post(`/music/admin/music/${trackId}/qq-sync`, null);
}

export {
    updateMusicConfigApi,
    listMusicConfigApi,
    listMusicTypeApi,
    refreshMusicDatabaseApi,
    syncAllQqMusicApi,
    syncQqMusicApi
};
