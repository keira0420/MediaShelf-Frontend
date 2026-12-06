import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = resolve(root, ".tmp-ass-timeline-test");

rmSync(outDir, { force: true, recursive: true });
mkdirSync(outDir, { recursive: true });

execFileSync(
    process.execPath,
    [
        "node_modules/typescript/bin/tsc",
        "src/utils/movie/assTimeline.ts",
        "--target",
        "ES2020",
        "--module",
        "ES2020",
        "--moduleResolution",
        "node",
        "--outDir",
        outDir,
        "--skipLibCheck"
    ],
    { cwd: root, stdio: "inherit" }
);

writeFileSync(resolve(outDir, "package.json"), "{\"type\":\"module\"}");
const { shiftAssSubtitleTimeline } = await import(pathToFileURL(resolve(outDir, "assTimeline.js")).href);

const source = `[Script Info]
Title: Demo

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:05.00,0:00:08.00,Default,,0,0,0,,Before seek
Dialogue: 0,0:00:40.00,0:00:42.50,Default,,0,0,0,,After seek
Dialogue: 0,0:01:00.00,0:01:03.00,Default,,0,0,0,,Comma, in text
`;

const shifted = shiftAssSubtitleTimeline(source, 10);

assert(!shifted.includes("Before seek"));
assert(shifted.includes("Dialogue: 0,0:00:30.00,0:00:32.50,Default,,0,0,0,,After seek"));
assert(shifted.includes("Dialogue: 0,0:00:50.00,0:00:53.00,Default,,0,0,0,,Comma, in text"));

const reordered = `[Events]
Format: Text, End, Start, Style
Dialogue: Hello,0:00:12.00,0:00:10.00,Default
`;
assert(shiftAssSubtitleTimeline(reordered, 10).includes("Dialogue: Hello,0:00:02.00,0:00:00.00,Default"));

rmSync(outDir, { force: true, recursive: true });
console.log("ASS timeline tests passed");
