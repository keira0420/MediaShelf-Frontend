export interface Series {
    id: number;
    category: string | null;
    title: string;
    seasonNo: number | null;
    originalTitle: string | null;
    summary: string | null;
    coverUrl: string | null;
    createTime: string;
    updateTime: string;
    isActive: boolean;
}

export interface SeriesEpisode {
    id: number;
    seriesId: number;
    episodeNo: number;
    title: string | null;
    intro: string | null;
    airDate: string | null;
    durationSec: number | null;
    createTime: string;
    updateTime: string;
    isActive: boolean;
}

export interface SeriesEpisodeFile {
    id: number;
    episodeId: number;
    localFilePath: string;
    ext: string;
    variant: string | null;
    fileSize: number | null;
    durationSec: number | null;
    bitrateKbps: number | null;
    videoWidth: number | null;
    videoHeight: number | null;
    createTime: string;
    updateTime: string;
    isActive: boolean;
}

export interface SeriesInfo {
    id: number;
    seriesSourceId: number;
    seriesId: number;
    rating: number | null;
    ratingCount: number | null;
    language: string | null;
    country: string | null;
    releaseDate: string | null;
    runtimeMinutes: number | null;
    intro: string | null;
    createTime: string;
    updateTime: string;
    isActive: boolean;
}

export interface SeriesSource {
    id: number;
    seriesId: number;
    source: string;
    sourceId: string;
    sourceUrl: string;
    lastSyncTime: string;
    createTime: string;
    updateTime: string;
    isActive: boolean;
}

export interface SeriesCredit {
    personId: number;
    personName: string;
    roleType: string;
    characterName: string | null;
    sortOrder: number;
}
