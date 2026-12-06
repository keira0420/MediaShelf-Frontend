import http from "@/utils/http";
import type {
    SeriesGetSeriesResponse,
    SeriesPlaybackHeartbeatRequest,
    SeriesPlaybackHeartbeatResponse,
    SeriesPlaybackPrepareRequest,
    SeriesPlaybackPrepareResponse,
    SeriesPlaybackSubtitle,
    SeriesPageSeriesResponse,
    SeriesQueryType,
    SeriesSeriesResponse,
    SeriesSourcePretranscodeResponse,
    SeriesSummaryResponse
} from "@/interface";

function listSeriesApi(): Promise<SeriesSeriesResponse> {
    return http.get("/series/series/", null);
}

function pageSeriesApi(params: {
    page: number;
    pageSize: number;
    query: string;
    queryType: SeriesQueryType;
}): Promise<SeriesPageSeriesResponse> {
    return http.get("/series/series/page", params);
}

function countSeriesApi(): Promise<number> {
    return http.get("/series/series/statistics/count", null);
}

function getSeriesDetailApi(seriesId: number | string): Promise<SeriesGetSeriesResponse> {
    return http.get(`/series/series/${seriesId}`, null);
}

function getSeriesSummaryApi(params: { seriesId: number | null }): Promise<SeriesSummaryResponse> {
    return http.get(`/series/series/summary/${params.seriesId}`, null);
}

function prepareSeriesPlaybackApi(params: SeriesPlaybackPrepareRequest): Promise<SeriesPlaybackPrepareResponse> {
    return http.post("/series/playback/prepare", params);
}

function heartbeatSeriesPlaybackApi(params: SeriesPlaybackHeartbeatRequest): Promise<SeriesPlaybackHeartbeatResponse> {
    return http.post("/series/playback/heartbeat", params);
}

function getSeriesSubtitleContextApi(sessionId: string): Promise<SeriesPlaybackSubtitle | null> {
    return http.get("/series/playback/subtitle-context", { sessionId });
}

function parseSeriesSubtitleApi(seriesEpisodeFileId: number): Promise<boolean> {
    return http.post(`/series/playback/parse-subtitle?seriesEpisodeFileId=${seriesEpisodeFileId}`, null);
}

function startSeriesSourcePretranscodeApi(seriesEpisodeFileId: number): Promise<SeriesSourcePretranscodeResponse> {
    return http.post(`/series/playback/pretranscode/source?seriesEpisodeFileId=${seriesEpisodeFileId}`, null);
}

function getSeriesSourcePretranscodeStatusApi(jobId: string): Promise<SeriesSourcePretranscodeResponse> {
    return http.get(`/series/playback/pretranscode/source/status`, { jobId });
}

function getSeriesSourcePretranscodeStatusByFileApi(seriesEpisodeFileId: number): Promise<SeriesSourcePretranscodeResponse | null> {
    return http.get(`/series/playback/pretranscode/source/status-by-file`, { seriesEpisodeFileId });
}

export {
    listSeriesApi,
    pageSeriesApi,
    countSeriesApi,
    getSeriesDetailApi,
    getSeriesSummaryApi,
    prepareSeriesPlaybackApi,
    heartbeatSeriesPlaybackApi,
    getSeriesSubtitleContextApi,
    parseSeriesSubtitleApi,
    startSeriesSourcePretranscodeApi,
    getSeriesSourcePretranscodeStatusApi,
    getSeriesSourcePretranscodeStatusByFileApi
};
