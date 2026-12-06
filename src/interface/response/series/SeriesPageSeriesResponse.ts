import type { Series } from "@/interface/schemas";

export type SeriesQueryType = "TITLE" | "GENRE" | "PERSON" | "YEAR" | "LANGUAGE" | "COUNTRY";

export interface SeriesPageSeriesResponse {
    records: Series[];
    total: number;
    size: number;
    current: number;
    pages: number;
}
