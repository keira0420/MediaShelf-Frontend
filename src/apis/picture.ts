import http from "@/utils/http";
import request from "@/utils/request";
import type {
    PictureFile,
    PictureFileDetail,
    PictureFolder,
    PictureIllustration,
    PictureIllustrationStyle,
    PicturePage,
    PicturePageQuery,
    PictureSearch,
    PictureSearchQuery
} from "@/interface";

function getPictureRootApi(): Promise<PictureFolder> {
    return http.get("/picture/picture/root", null);
}

function listPictureChildFoldersApi(folderId: number): Promise<PictureFolder[]> {
    return http.get(`/picture/picture/folders/${folderId}/folders`, null);
}

function pagePictureFilesApi(folderId: number, params: PicturePageQuery): Promise<PicturePage> {
    return http.get(`/picture/picture/folders/${folderId}/files`, params);
}

function countPictureFilesApi(): Promise<number> {
    return http.get("/picture/picture/files/count", null);
}

function searchPictureApi(params: PictureSearchQuery): Promise<PictureSearch> {
    return http.get("/picture/picture/search", params);
}

function getPictureFileDetailApi(fileId: number): Promise<PictureFileDetail> {
    return http.get(`/picture/picture/files/${fileId}`, null);
}

function createPictureFolderApi(params: { parentFolderId: number; name: string }): Promise<void> {
    return http.post("/picture/picture/folders", params);
}

function renamePictureFolderApi(folderId: number, params: { name: string }): Promise<void> {
    return http.patch(`/picture/picture/folders/${folderId}/name`, params);
}

function movePictureFolderApi(folderId: number, params: { targetParentFolderId: number }): Promise<void> {
    return http.patch(`/picture/picture/folders/${folderId}/move`, params);
}

function deletePictureFolderApi(folderId: number, recursive: boolean): Promise<void> {
    return http.delete(`/picture/picture/folders/${folderId}?recursive=${recursive}`, null);
}

function renamePictureFileApi(fileId: number, params: { filename: string }): Promise<void> {
    return http.patch(`/picture/picture/files/${fileId}/name`, params);
}

function movePictureFilesApi(params: { fileIds: number[]; targetFolderId: number }): Promise<void> {
    return http.patch("/picture/picture/files/move", params);
}

function deletePictureFilesApi(params: { fileIds: number[] }): Promise<void> {
    return request({ method: "delete", url: "/picture/picture/files", data: params });
}

function listPictureIllustrationStylesApi(): Promise<PictureIllustrationStyle[]> {
    return http.get("/picture/picture/illustration/styles", null);
}

function listPictureIllustrationsApi(fileId: number): Promise<PictureIllustration[]> {
    return http.get(`/picture/picture/files/${fileId}/illustrations`, null);
}

function generatePictureIllustrationApi(fileId: number, requestId: string, style: string): Promise<string> {
    return http.post(`/picture/picture/files/${fileId}/illustration?requestId=${encodeURIComponent(requestId)}&style=${encodeURIComponent(style)}`, null);
}

function pictureThumbnailUrl(fileId: number, size: number): string {
    return `/picture/picture/files/${fileId}/thumbnail?size=${size}`;
}

function pictureContentUrl(fileId: number): string {
    return `/picture/picture/files/${fileId}/content`;
}

export {
    getPictureRootApi,
    listPictureChildFoldersApi,
    pagePictureFilesApi,
    countPictureFilesApi,
    searchPictureApi,
    getPictureFileDetailApi,
    createPictureFolderApi,
    renamePictureFolderApi,
    movePictureFolderApi,
    deletePictureFolderApi,
    renamePictureFileApi,
    movePictureFilesApi,
    deletePictureFilesApi,
    listPictureIllustrationStylesApi,
    listPictureIllustrationsApi,
    generatePictureIllustrationApi,
    pictureThumbnailUrl,
    pictureContentUrl
};

export type { PictureFile };
