export type SeriesPlayVariant = "SOURCE" | "HIGH_1080P" | "LOW_1080P";

export type SeriesPlaybackPrepareStatus = "READY" | "PREPARING" | "FAILED" | string;

export type SeriesPlaybackSessionState = "ACTIVE" | "REPLACED" | "EXPIRED" | string;

export type SeriesSourcePretranscodeStatus = "PENDING" | "RUNNING" | "SUCCESS" | "FAILED" | string;

export interface SeriesPlaybackSubtitleTrack {
    id: string;
    label: string;
    language: string;
    format: string;
    url: string;
}

export interface SeriesPlaybackSubtitle {
    defaultTrackId: string;
    tracks: SeriesPlaybackSubtitleTrack[];
}

export interface SeriesPlaybackPrepareRequest {
    seriesEpisodeFileId: number;
    variant?: SeriesPlayVariant;
    positionSec?: number;
}

export interface SeriesPlaybackPrepareResponse {
    sessionId: string;
    playUrl: string;
    variant: SeriesPlayVariant | string;
    resumePositionSec: number;
    playbackStartPositionSec?: number;
    durationSec?: number;
    status: SeriesPlaybackPrepareStatus;
    hintCodes: string[];
    heartbeatIntervalSec: number;
    errorCode: string | null;
    subtitle?: SeriesPlaybackSubtitle | null;
}

export interface SeriesPlaybackHeartbeatRequest {
    sessionId: string;
    seriesEpisodeFileId: number;
    currentTimeSec: number;
    paused: boolean;
    variant: SeriesPlayVariant | string;
}

export interface SeriesPlaybackHeartbeatResponse {
    sessionState: SeriesPlaybackSessionState;
    persistedProgressSec: number | null;
}

export interface SeriesSourcePretranscodeResponse {
    jobId: string;
    seriesEpisodeFileId: number;
    variant: string;
    status: SeriesSourcePretranscodeStatus;
    totalWindows: number;
    finishedWindows: number;
    successWindows: number;
    failedWindows: number;
    progressPercent: number;
    message: string | null;
    createdAtEpochMs: number | null;
    startedAtEpochMs: number | null;
    finishedAtEpochMs: number | null;
    lastHeartbeatEpochMs: number | null;
}
