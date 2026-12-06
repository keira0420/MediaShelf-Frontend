import type { Series, SeriesCredit, SeriesEpisode, SeriesEpisodeFile, SeriesInfo, SeriesSource } from "@/interface/schemas";

export interface SeriesEpisodeResponse {
    episode: SeriesEpisode;
    files: SeriesEpisodeFile[];
}

export interface SeriesGetSeriesResponse {
    series: Series;
    seriesInfo: SeriesInfo | null;
    seriesSources: SeriesSource[];
    episodes: SeriesEpisodeResponse[];
    genres: string[];
    directors: SeriesCredit[];
    scriptwriters: SeriesCredit[];
    actors: SeriesCredit[];
}
