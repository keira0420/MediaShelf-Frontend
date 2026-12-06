import http from "@/utils/http";

function updateSeriesConfigApi(params: any): any {
    return http.put("/series/series/admin/config", params);
}

function listSeriesConfigApi(): any {
    return http.get("/series/series/admin/config", null);
}

function listSeriesTypeApi(): any {
    return http.get("/series/series/admin/file-type", null);
}

function refreshSeriesDatabaseApi(): any {
    return http.post("/series/series/admin/refresh", null);
}

export {
    updateSeriesConfigApi,
    listSeriesConfigApi,
    listSeriesTypeApi,
    refreshSeriesDatabaseApi
};
