import http from "@/utils/http";
import type {
    MusicAlbum,
    MusicPageTrackResponse,
    MusicPlaylist,
    MusicProgress,
    MusicSummaryResponse,
    MusicTrack,
    MusicTrackDetailResponse
} from "@/interface";

function pageMusicApi(params: {
    page: number;
    pageSize: number;
    query: string;
}): Promise<MusicPageTrackResponse> {
    return http.get("/music/music/page", params);
}

function countMusicApi(): Promise<number> {
    return http.get("/music/music/statistics/music/count", null);
}

function getMusicTrackApi(trackId: number): Promise<MusicTrackDetailResponse> {
    return http.get(`/music/music/${trackId}`, null);
}

function getMusicSummaryApi(trackId: number): Promise<MusicSummaryResponse> {
    return http.get(`/music/music/summary/${trackId}`, null);
}

function getMusicLyricApi(trackId: number): Promise<string> {
    return http.get(`/music/music/lyric/${trackId}`, null);
}

function listMusicAlbumsApi(): Promise<MusicAlbum[]> {
    return http.get("/music/music/albums", null);
}

function countMusicAlbumsApi(): Promise<number> {
    return http.get("/music/music/statistics/albums/count", null);
}

function listMusicPlaylistApi(): Promise<MusicPlaylist[]> {
    return http.get("/music/playlist", null);
}

function createMusicPlaylistApi(params: {
    playlistName: string;
    description?: string;
}): Promise<MusicPlaylist> {
    return http.post("/music/playlist", params);
}

function updateMusicPlaylistApi(playlistId: number, params: {
    playlistName: string;
    description?: string;
}): Promise<MusicPlaylist> {
    return http.patch(`/music/playlist/${playlistId}`, params);
}

function deleteMusicPlaylistApi(playlistId: number): Promise<void> {
    return http.delete(`/music/playlist/${playlistId}`, null);
}

function listMusicPlaylistTracksApi(playlistId: number): Promise<MusicTrack[]> {
    return http.get(`/music/playlist/${playlistId}/tracks`, null);
}

function addMusicPlaylistTrackApi(playlistId: number, trackId: number): Promise<void> {
    return http.post(`/music/playlist/${playlistId}/tracks/${trackId}`, null);
}

function removeMusicPlaylistTrackApi(playlistId: number, trackId: number): Promise<void> {
    return http.delete(`/music/playlist/${playlistId}/tracks/${trackId}`, null);
}

function reorderMusicPlaylistTracksApi(playlistId: number, trackIds: number[]): Promise<void> {
    return http.patch(`/music/playlist/${playlistId}/tracks/order`, { trackIds });
}

function getMusicProgressApi(trackId: number): Promise<MusicProgress | null> {
    return http.get(`/music/progress/${trackId}`, null);
}

function updateMusicProgressApi(params: {
    mediaId: number;
    progress: number;
    subProgress?: number;
}): Promise<void> {
    return http.put("/music/progress", params);
}

export {
    pageMusicApi,
    countMusicApi,
    getMusicTrackApi,
    getMusicSummaryApi,
    getMusicLyricApi,
    listMusicAlbumsApi,
    countMusicAlbumsApi,
    listMusicPlaylistApi,
    createMusicPlaylistApi,
    updateMusicPlaylistApi,
    deleteMusicPlaylistApi,
    listMusicPlaylistTracksApi,
    addMusicPlaylistTrackApi,
    removeMusicPlaylistTrackApi,
    reorderMusicPlaylistTracksApi,
    getMusicProgressApi,
    updateMusicProgressApi
};
