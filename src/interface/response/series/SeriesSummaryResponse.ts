export type SeriesSummaryStatus = "GENERATING" | "SUCCESS" | "FAILED" | string;

export interface SeriesSummaryResponse {
    status: SeriesSummaryStatus;
    result: string | null;
}
