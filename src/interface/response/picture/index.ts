export interface PictureFolder {
    id: number;
    parentId?: number | null;
    name: string;
    relativePath: string;
    isRoot?: number | null;
    createTime?: string | null;
    updateTime?: string | null;
}

export interface PictureFile {
    id: number;
    folderId: number;
    filename: string;
    relativePath: string;
    ext: string;
    fileSize?: number | null;
    lastModifiedTime?: string | null;
    width?: number | null;
    height?: number | null;
    takenTime?: string | null;
    createTime?: string | null;
    updateTime?: string | null;
}

export interface PictureMetadata {
    id?: number | null;
    pictureFileId?: number | null;
    takenTime?: string | null;
    cameraMake?: string | null;
    cameraModel?: string | null;
    lensModel?: string | null;
    aperture?: string | null;
    shutterSpeed?: string | null;
    iso?: number | null;
    focalLength?: string | null;
    gpsLatitude?: number | null;
    gpsLongitude?: number | null;
    gpsAltitude?: number | null;
    orientation?: number | null;
    rawPayload?: string | null;
}

export interface PictureFileDetail {
    file: PictureFile;
    metadata?: PictureMetadata | null;
}

export interface PicturePage {
    page: number;
    pageSize: number;
    total: number;
    records: PictureFile[];
}

export interface PictureConfig {
    pictureBaseLocate: string;
    pictureFileType: string;
}

export type PictureSortBy = "name" | "takenTime" | "lastModifiedTime";
export type PictureSortOrder = "asc" | "desc";

export interface PicturePageQuery {
    page: number;
    pageSize: number;
    query?: string;
    sortBy?: PictureSortBy;
    sortOrder?: PictureSortOrder;
}

export interface PictureSearchItem {
    score: number;
    file: PictureFile;
}

export interface PictureSearch {
    query: string;
    topK: number;
    scoreThreshold: number;
    total: number;
    records: PictureSearchItem[];
}

export interface PictureSearchQuery {
    query: string;
    topK?: number;
    scoreThreshold?: number;
}

export interface PictureIllustrationStyle {
    name: string;
    displayName: string;
}

export interface PictureIllustration {
    style: string;
    styleDisplayName: string;
    url: string;
    prompt?: string | null;
    createTime?: string | null;
}
