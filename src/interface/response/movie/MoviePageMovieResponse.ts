import type { Movie } from "@/interface/schemas";

export type MovieQueryType = "TITLE" | "GENRE" | "PERSON" | "YEAR" | "LANGUAGE" | "COUNTRY";

export interface MoviePageMovieResponse {
    records: Movie[];
    total: number;
    size: number;
    current: number;
    pages: number;
}
