import type { Movie, MovieCredit, MovieFile, MovieInfo, MovieSource } from "@/interface/schemas";

export interface MovieGetMovieResponse {
    movie: Movie;
    movieInfo: MovieInfo | null;
    movieSources: MovieSource[];
    movieFiles: MovieFile[];
    genres: string[];
    directors: MovieCredit[];
    scriptwriters: MovieCredit[];
    actors: MovieCredit[];
}
