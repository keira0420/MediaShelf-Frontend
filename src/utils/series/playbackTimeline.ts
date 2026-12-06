type PlaybackStart = {
    resumePositionSec?: number;
    playbackStartPositionSec?: number;
};

export function normalizeAbsolutePlaybackTime(value: number, durationSec?: number): number {
    const finiteValue = Number.isFinite(Number(value)) ? Number(value) : 0;
    const normalized = Math.max(0, finiteValue);
    const finiteDuration = Number.isFinite(Number(durationSec)) ? Number(durationSec) : 0;
    return finiteDuration > 0 ? Math.min(normalized, finiteDuration) : normalized;
}

export function resolveAbsolutePlaybackStart(
    prepared: PlaybackStart,
    fallbackPositionSec: number
): number {
    return normalizeAbsolutePlaybackTime(
        Number(prepared.resumePositionSec ?? fallbackPositionSec)
    );
}

export function resolveHlsLoadStart(
    mediaCurrentTimeSec: number,
    pendingStartPositionSec: number | null
): number {
    return normalizeAbsolutePlaybackTime(
        pendingStartPositionSec ?? mediaCurrentTimeSec
    );
}
