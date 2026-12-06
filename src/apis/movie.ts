import http from "@/utils/http";
import type {
    MovieGetMovieResponse,
    MoviePlaybackHeartbeatRequest,
    MoviePlaybackHeartbeatResponse,
    MoviePlaybackPrepareRequest,
    MoviePlaybackPrepareResponse,
    MoviePlaybackSubtitle,
    MovieSourcePretranscodeResponse,
    MovieMovieResponse,
    MoviePageMovieResponse,
    MovieQueryType,
    MovieSummaryResponse
} from "@/interface";

function listMovieApi(): Promise<MovieMovieResponse> {
    return http.get("/movie/movie/", null);
}

function pageMovieApi(params: {
    page: number;
    pageSize: number;
    query: string;
    queryType: MovieQueryType;
}): Promise<MoviePageMovieResponse> {
    return http.get("/movie/movie/page", params);
}

function countMoviesApi(): Promise<number> {
    return http.get("/movie/movie/statistics/count", null);
}

function getMovieDetailApi(movieId: number | string): Promise<MovieGetMovieResponse> {
    return http.get(`/movie/movie/${movieId}`, null);
}

function getMovieSummaryApi(params: { movieId: number | null }): Promise<MovieSummaryResponse> {
    return http.get(`/movie/movie/summary/${params.movieId}`, null);
}

function prepareMoviePlaybackApi(params: MoviePlaybackPrepareRequest): Promise<MoviePlaybackPrepareResponse> {
    return http.post("/movie/playback/prepare", params);
}

function heartbeatMoviePlaybackApi(params: MoviePlaybackHeartbeatRequest): Promise<MoviePlaybackHeartbeatResponse> {
    return http.post("/movie/playback/heartbeat", params);
}

function getMovieSubtitleContextApi(sessionId: string): Promise<MoviePlaybackSubtitle | null> {
    return http.get("/movie/playback/subtitle-context", { sessionId });
}

function parseMovieSubtitleApi(movieFileId: number): Promise<boolean> {
    return http.post(`/movie/playback/parse-subtitle?movieFileId=${movieFileId}`, null);
}

function startMovieSourcePretranscodeApi(movieFileId: number): Promise<MovieSourcePretranscodeResponse> {
    return http.post(`/movie/playback/pretranscode/source?movieFileId=${movieFileId}`, null);
}

function getMovieSourcePretranscodeStatusApi(jobId: string): Promise<MovieSourcePretranscodeResponse> {
    return http.get(`/movie/playback/pretranscode/source/status`, { jobId });
}

function getMovieSourcePretranscodeStatusByFileApi(movieFileId: number): Promise<MovieSourcePretranscodeResponse | null> {
    return http.get(`/movie/playback/pretranscode/source/status-by-file`, { movieFileId });
}

export {
    listMovieApi,
    pageMovieApi,
    countMoviesApi,
    getMovieDetailApi,
    getMovieSummaryApi,
    prepareMoviePlaybackApi,
    heartbeatMoviePlaybackApi,
    getMovieSubtitleContextApi,
    parseMovieSubtitleApi,
    startMovieSourcePretranscodeApi,
    getMovieSourcePretranscodeStatusApi,
    getMovieSourcePretranscodeStatusByFileApi
};
