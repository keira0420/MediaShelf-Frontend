export interface Movie {
    id: number;
    title: string;
    originalTitle: string | null;
    summary: string | null;
    coverUrl: string | null;
    createTime: string;
    updateTime: string;
    isActive: boolean;
}

export interface MovieInfo {
    id: number;
    movieSourceId: number;
    movieId: number;
    rating: number | null;
    ratingCount: number | null;
    language: string | null;
    country: string | null;
    releaseDate: string | null;
    runtimeMinutes: number | null;
    runtimeSec?: number | null;
    durationSec?: number | null;
    totalDurationSec?: number | null;
    intro: string | null;
    createTime: string;
    updateTime: string;
    isActive: boolean;
}

export interface MovieSource {
    id: number;
    movieId: number;
    source: string;
    sourceId: string;
    sourceUrl: string;
    lastSyncTime: string;
    createTime: string;
    updateTime: string;
    isActive: boolean;
}

export interface MovieFile {
    id: number;
    movieId: number;
    localFilePath: string;
    ext: string;
    variant: string | null;
    fileSize: number;
    runtimeSec?: number | null;
    durationSec?: number | null;
    totalDurationSec?: number | null;
    createTime: string;
    updateTime: string;
    isActive: boolean;
}

export interface MovieCredit {
    personId: number;
    personName: string;
    roleType: string;
    characterName: string | null;
    sortOrder: number;
}
