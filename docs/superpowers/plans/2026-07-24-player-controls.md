# Player Volume and Playback Rate Controls Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add consistent volume/mute and fixed playback-rate controls to the series and movie player pages.

**Architecture:** Keep playback lifecycle and HLS behavior in each existing page. Add one small pure utility for fixed rate options, volume normalization, and mute restoration; both pages bind their local `<video>` element to that utility-backed state and reapply it whenever `initPlayer` creates a player.

**Tech Stack:** Vue 3 `<script setup>`, TypeScript, Naive UI `n-select`, Iconify, Node `assert`, esbuild, `vue-tsc`, Vite.

---

### Task 1: Add testable player-control rules

**Files:**
- Create: `src/utils/playerControls.ts`
- Create: `scripts/verify-player-controls.cjs`

- [ ] **Step 1: Write the failing test**

Create a Node verification script that bundles `src/utils/playerControls.ts` with esbuild and asserts:

```js
assert.deepEqual(PLAYBACK_RATE_OPTIONS.map(option => option.value), [0.5, 0.75, 1, 1.5, 2]);
assert.equal(normalizePlayerVolume(-1), 0);
assert.equal(normalizePlayerVolume(2), 1);
assert.equal(normalizePlayerVolume(Number.NaN), 1);
assert.equal(resolveMutedVolume(0.72, 0), 0.72);
assert.equal(resolveMutedVolume(0.72, 0.4), 0.4);
assert.equal(resolveMutedVolume(0, 0.4), 0.4);
assert.equal(resolvePlayerPlaybackRate(3), 1);
```

- [ ] **Step 2: Run it and verify the failure is about missing exports**

Run: `node scripts/verify-player-controls.cjs`

Expected: FAIL because `src/utils/playerControls.ts` does not exist yet.

- [ ] **Step 3: Implement the minimal utility**

Export:

```ts
export const PLAYBACK_RATE_OPTIONS = [
    { label: "0.5×", value: 0.5 },
    { label: "0.75×", value: 0.75 },
    { label: "1×", value: 1 },
    { label: "1.5×", value: 1.5 },
    { label: "2×", value: 2 }
] as const;

export function normalizePlayerVolume(value: number): number;
export function resolveMutedVolume(previousVolume: number, nextVolume: number): number;
export function resolvePlayerPlaybackRate(value: number): number;
```

Clamp volume to `0..1`, use `1` for non-finite volume input, remember a positive previous volume when muting, restore `0.4` when no positive previous volume exists, and accept only the five fixed rates (otherwise `1`).

- [ ] **Step 4: Run the focused test**

Run: `node scripts/verify-player-controls.cjs`

Expected: PASS with all assertions satisfied.

### Task 2: Wire controls into both player pages

**Files:**
- Modify: `src/views/series-play/index.vue`
- Modify: `src/views/movie-play/index.vue`

- [ ] **Step 1: Add local state and handlers in both `<script setup>` blocks**

Add the shared `PLAYBACK_RATE_OPTIONS`, `normalizePlayerVolume`, `resolveMutedVolume`, and `resolvePlayerPlaybackRate` imports; add `playerVolume = ref(1)`, `playerMuted = ref(false)`, `previousPlayerVolume = ref(1)`, and `playerPlaybackRate = ref(1)`. Implement handlers that update the refs, apply `video.volume`, `video.muted`, and `video.playbackRate` when a video exists, and call `showPlayerControls()` on user interaction.

- [ ] **Step 2: Apply state whenever `initPlayer` obtains the video element**

Immediately after the existing `const video = videoRef.value` guard in each page, assign:

```ts
video.volume = playerVolume.value;
video.muted = playerMuted.value;
video.playbackRate = playerPlaybackRate.value;
```

Keep the existing event listener and HLS setup unchanged.

- [ ] **Step 3: Add the controls to both templates**

In `.timeline-controls`, before the fullscreen button, add a button with a volume icon and an `input type="range"` bound to `playerVolume`, `min="0"`, `max="1"`, `step="0.01"`; stop propagation on click/input and call the matching handlers. In `.play-controls`, add an `n-select` labeled `倍速` using `PLAYBACK_RATE_OPTIONS`, with `:value="playerPlaybackRate"` and `@update:value` bound to the rate handler.

- [ ] **Step 4: Add responsive styles without changing existing playback layout semantics**

Add a compact `.timeline-volume-control` flex group and `.timeline-volume-slider` width; extend the desktop grid with a volume column and reduce the mobile slider width so the existing progress and fullscreen controls remain usable.

- [ ] **Step 5: Run the focused utility test**

Run: `node scripts/verify-player-controls.cjs`

Expected: PASS, including source assertions that both player templates expose volume and rate controls.

### Task 3: Verify the complete frontend

**Files:**
- Verify: `src/views/series-play/index.vue`
- Verify: `src/views/movie-play/index.vue`
- Verify: `src/utils/playerControls.ts`

- [ ] **Step 1: Run type checking**

Run: `npm run typecheck`

Expected: exit code `0` with no TypeScript/Vue diagnostics.

- [ ] **Step 2: Run the focused regression script again**

Run: `node scripts/verify-player-controls.cjs`

Expected: PASS.

- [ ] **Step 3: Run the production build**

Run: `npm run build`

Expected: exit code `0` and a generated production bundle.

- [ ] **Step 4: Review the final diff**

Run: `git diff --check; git diff -- src/utils/playerControls.ts scripts/verify-player-controls.cjs src/views/series-play/index.vue src/views/movie-play/index.vue`

Expected: no whitespace errors; only the requested control utility, regression script, and two player pages are changed apart from the design/plan documentation.
