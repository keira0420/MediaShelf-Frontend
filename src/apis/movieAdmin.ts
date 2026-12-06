import http from "@/utils/http";

function updateMovieConfigApi(params: any): any {
    return http.patch("/movie/admin/config", params);
}

function listMovieConfigApi(): any {
    return http.get("/movie/admin/config", null);
}

function listMovieTypeApi(): any {
    return http.get("/movie/admin/design/movie-type", null);
}

function refreshMovieDatabaseApi(): any {
    return http.post("/movie/admin/refresh-database", null);
}

function syncAllDoubanMovieApi(): any {
    return http.post("/movie/admin/movie/douban-sync", null);
}

function syncDoubanMovieApi(movieId: number): any {
    return http.post(`/movie/admin/movie/${movieId}/douban-sync`, null);
}

export {
    updateMovieConfigApi,
    listMovieConfigApi,
    listMovieTypeApi,
    refreshMovieDatabaseApi,
    syncAllDoubanMovieApi,
    syncDoubanMovieApi
};
