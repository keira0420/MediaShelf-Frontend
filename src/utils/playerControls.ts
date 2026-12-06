export const PLAYBACK_RATE_OPTIONS = [
    { label: "0.5×", value: 0.5 },
    { label: "0.75×", value: 0.75 },
    { label: "1×", value: 1 },
    { label: "1.5×", value: 1.5 },
    { label: "2×", value: 2 }
] as const;

const DEFAULT_RESTORED_VOLUME = 0.4;

export function normalizePlayerVolume(value: number): number {
    if (!Number.isFinite(value)) {
        return 1;
    }
    return Math.min(1, Math.max(0, value));
}

export function resolveMutedVolume(previousVolume: number, nextVolume: number): number {
    const normalizedNextVolume = normalizePlayerVolume(nextVolume);
    if (normalizedNextVolume > 0) {
        return normalizedNextVolume;
    }
    const normalizedPreviousVolume = normalizePlayerVolume(previousVolume);
    return normalizedPreviousVolume > 0 ? normalizedPreviousVolume : DEFAULT_RESTORED_VOLUME;
}

export function resolvePlayerPlaybackRate(value: number): number {
    return PLAYBACK_RATE_OPTIONS.some(option => option.value === value) ? value : 1;
}
