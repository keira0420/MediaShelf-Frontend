export type PlaybackIntent = "playing" | "paused";

export type PlaybackOperationToken = Readonly<{
    epoch: number;
    episodeId: number;
}>;

type PlaybackOperationStateOptions = {
    pausedHeartbeatThrottleMs?: number;
};

class PlaybackOperationState {
    private epoch = 0;
    private playbackIntent: PlaybackIntent = "playing";
    private playbackIntentVersion = 0;
    private lastPausedHeartbeatAt: number | null = null;
    private readonly pausedHeartbeatThrottleMs: number;

    constructor(options: PlaybackOperationStateOptions = {}) {
        this.pausedHeartbeatThrottleMs = Math.max(
            0,
            Number(options.pausedHeartbeatThrottleMs) || 1000
        );
    }

    begin(episodeId: number): PlaybackOperationToken {
        this.epoch += 1;
        return {
            epoch: this.epoch,
            episodeId
        };
    }

    invalidate(): void {
        this.epoch += 1;
    }

    isCurrent(token: PlaybackOperationToken, currentEpisodeId: number | null): boolean {
        return token.epoch === this.epoch
            && token.episodeId === currentEpisodeId;
    }

    commit(
        token: PlaybackOperationToken,
        currentEpisodeId: number | null,
        commitState: () => void
    ): boolean {
        if (!this.isCurrent(token, currentEpisodeId)) {
            return false;
        }
        commitState();
        return true;
    }

    setPlaybackIntent(intent: PlaybackIntent): number {
        this.playbackIntentVersion += 1;
        this.playbackIntent = intent;
        if (intent === "playing") {
            this.markPlaybackResumed();
        }
        return this.playbackIntentVersion;
    }

    restorePlaybackIntentIfCurrent(
        expectedVersion: number,
        previousIntent: PlaybackIntent
    ): boolean {
        if (this.playbackIntentVersion !== expectedVersion) {
            return false;
        }
        this.setPlaybackIntent(previousIntent);
        return true;
    }

    getPlaybackIntent(): PlaybackIntent {
        return this.playbackIntent;
    }

    markPlaybackResumed(): void {
        this.lastPausedHeartbeatAt = null;
    }

    shouldSchedulePausedHeartbeat(now: number): boolean {
        const safeNow = Number.isFinite(Number(now)) ? Number(now) : 0;
        if (
            this.lastPausedHeartbeatAt !== null
            && safeNow - this.lastPausedHeartbeatAt <= this.pausedHeartbeatThrottleMs
        ) {
            return false;
        }
        this.lastPausedHeartbeatAt = safeNow;
        return true;
    }
}

export function createPlaybackOperationState(
    options: PlaybackOperationStateOptions = {}
): PlaybackOperationState {
    return new PlaybackOperationState(options);
}

export async function runGuardedPlaybackOperation<T>(
    setActive: (active: boolean) => void,
    operation: () => Promise<T>,
    shouldFinalize: () => boolean = () => true
): Promise<T> {
    setActive(true);
    try {
        return await operation();
    } finally {
        if (shouldFinalize()) {
            setActive(false);
        }
    }
}
