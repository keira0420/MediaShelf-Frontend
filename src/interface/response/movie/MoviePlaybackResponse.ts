export type MoviePlayVariant = "SOURCE" | "HIGH_1080P" | "LOW_1080P";

export type MoviePlaybackPrepareStatus = "READY" | "PREPARING" | "FAILED" | string;

export type MoviePlaybackSessionState = "ACTIVE" | "REPLACED" | "EXPIRED" | string;

export type MovieSourcePretranscodeStatus = "PENDING" | "RUNNING" | "SUCCESS" | "FAILED" | string;

export interface MoviePlaybackSubtitleTrack {
    id: string;
    label: string;
    language: string;
    format: string;
    url: string;
}

export interface MoviePlaybackSubtitle {
    defaultTrackId: string;
    tracks: MoviePlaybackSubtitleTrack[];
}

export interface MoviePlaybackPrepareRequest {
    movieFileId: number;
    variant?: MoviePlayVariant;
    positionSec?: number;
}

export interface MoviePlaybackPrepareResponse {
    sessionId: string;
    playUrl: string;
    variant: MoviePlayVariant | string;
    resumePositionSec: number;
    playbackStartPositionSec?: number;
    durationSec?: number;
    status: MoviePlaybackPrepareStatus;
    hintCodes: string[];
    heartbeatIntervalSec: number;
    errorCode: string | null;
    subtitle?: MoviePlaybackSubtitle | null;
}

export interface MoviePlaybackHeartbeatRequest {
    sessionId: string;
    movieFileId: number;
    currentTimeSec: number;
    paused: boolean;
    variant: MoviePlayVariant | string;
}

export interface MoviePlaybackHeartbeatResponse {
    sessionState: MoviePlaybackSessionState;
    persistedProgressSec: number | null;
}

export interface MovieSourcePretranscodeResponse {
    jobId: string;
    movieFileId: number;
    variant: string;
    status: MovieSourcePretranscodeStatus;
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
