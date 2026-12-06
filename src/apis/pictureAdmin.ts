import http from "@/utils/http";
import type { PictureConfig } from "@/interface";

function listPictureConfigApi(): Promise<PictureConfig> {
    return http.get("/picture/admin/config", null);
}

function updatePictureConfigApi(params: Partial<Record<keyof PictureConfig, string | null>>): Promise<void> {
    return http.patch("/picture/admin/config", params);
}

function listPictureTypeApi(): Promise<any[]> {
    return http.get("/picture/admin/design/picture-type", null);
}

function refreshPictureDatabaseApi(): Promise<void> {
    return http.post("/picture/admin/refresh-database", null);
}

export {
    listPictureConfigApi,
    updatePictureConfigApi,
    listPictureTypeApi,
    refreshPictureDatabaseApi
};
