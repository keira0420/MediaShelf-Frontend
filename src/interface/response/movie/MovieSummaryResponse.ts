export type MovieSummaryStatus = "GENERATING" | "SUCCESS" | "FAILED" | string;

export interface MovieSummaryResponse {
    status: MovieSummaryStatus;
    result: string | null;
}
