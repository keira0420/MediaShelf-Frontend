export interface MusicTrack {
    id: number;
    title: string;
    subtitle?: string | null;
    albumId?: number | null;
    coverUrl?: string | null;
    durationSec?: number | null;
    releaseDate?: string | null;
    summary?: string | null;
    createTime?: string | null;
    updateTime?: string | null;
    isActive?: number | null;
    artistNames?: string | null;
}

export interface MusicArtist {
    id: number;
    artistName: string;
    alias?: string | null;
    avatarUrl?: string | null;
    sourceSummary?: string | null;
}

export interface MusicAlbum {
    id: number;
    albumName: string;
    coverUrl?: string | null;
    releaseDate?: string | null;
    company?: string | null;
    description?: string | null;
}

export interface MusicFile {
    id: number;
    trackId: number;
    localFilePath: string;
    ext: string;
    fileSize?: number | null;
    durationSec?: number | null;
    bitrateKbps?: number | null;
    sampleRateHz?: number | null;
    channels?: number | null;
    codec?: string | null;
}

export interface MusicLyric {
    id: number;
    trackId: number;
    source?: string | null;
    format?: string | null;
    content?: string | null;
}

export interface MusicPlaylist {
    id: number;
    userId: number;
    playlistName: string;
    description?: string | null;
    coverUrl?: string | null;
    createTime?: string | null;
    updateTime?: string | null;
}

export interface MusicPageTrackResponse {
    records: MusicTrack[];
    total: number;
    size: number;
    current: number;
    pages: number;
}

export interface MusicTrackDetailResponse {
    track: MusicTrack;
    album?: MusicAlbum | null;
    artists: MusicArtist[];
    files: MusicFile[];
    lyric?: MusicLyric | null;
}

export interface MusicProgress {
    mediaId?: number | null;
    progress?: number | null;
    mediaType?: string | null;
    subProgress?: number | null;
}

export type MusicSummaryStatus = "SUCCESS" | "GENERATING" | "FAILED";

export interface MusicSummaryResponse {
    status: MusicSummaryStatus;
    result: string | null;
}
