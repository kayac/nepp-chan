import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import type { Point } from "../web/src/lib/live2d/camera.js";

const PARTS_DIR = "web/public/live2d/neppchan-newyear";
const OFFSETS_FILE = "web/src/lib/live2d/newyearTrimOffsets.json";

interface Placed extends Point {
  file: string;
  changed: boolean;
}

const [, , designDir] = process.argv;
if (!designDir) {
  throw new Error("使い方: pnpm live2d:newyear <デザイン一式のフォルダ>");
}
const source = join(designDir, "02_neppchan_parts");
const placed: Placed[] = JSON.parse(
  await readFile(join(source, "placement.json"), "utf8"),
);
const changed = placed
  .filter((part) => part.changed)
  .map(({ file, x, y }) => ({ from: join(source, file), file, at: { x, y } }));

await mkdir(PARTS_DIR, { recursive: true });
await Promise.all(
  changed.map(async ({ from, file }) =>
    writeFile(join(PARTS_DIR, basename(file)), await readFile(from)),
  ),
);
const offsets = Object.fromEntries(
  changed
    .map(({ file, at }) => [basename(file), at] as const)
    .toSorted(([a], [b]) => (a < b ? -1 : 1)),
);
await writeFile(OFFSETS_FILE, `${JSON.stringify(offsets, null, 2)}\n`);
console.log(`取り込んだ年賀の画像: ${changed.length}`);
