import { execFile } from "node:child_process";
import { readdir, readFile, rm, writeFile } from "node:fs/promises";
import { promisify } from "node:util";
import type { Point } from "../web/src/lib/live2d/camera.js";
import { MODEL_SIZE } from "../web/src/lib/live2d/rig/rig-config.js";

const PARTS_DIR = "web/public/live2d/neppchan";
const OFFSETS_FILE = "web/src/lib/live2d/neppchanTrimOffsets.json";
// 縁の画素が、拡大・回転したときに透明へなじむだけの余白を残す
const MARGIN = 2;

const run = promisify(execFile);
const magick = async (...args: string[]) =>
  (await run("magick", args)).stdout.trim();
const numbersFrom = (text: string) => text.split(/[ x+]/).map(Number);

const sizeOf = async (path: string) =>
  numbersFrom(await magick(path, "-format", "%w %h", "info:"));

const trim = async (path: string) => {
  // -trim は四隅の色を背景とみなすので、黒い縁を足してから透明でない範囲を測る
  const [w, h, bx, by] = numbersFrom(
    await magick(
      path,
      ...["-alpha", "extract", "-bordercolor", "black", "-border", "1"],
      ...["-format", "%@", "info:"],
    ),
  );
  const x = Math.max(0, bx - 1 - MARGIN);
  const y = Math.max(0, by - 1 - MARGIN);
  const width = Math.min(MODEL_SIZE, bx - 1 + w + MARGIN) - x;
  const height = Math.min(MODEL_SIZE, by - 1 + h + MARGIN) - y;
  const { stdout: webp } = await run(
    "magick",
    [
      path,
      ...["-crop", `${width}x${height}+${x}+${y}`, "+repage", "-strip"],
      ...["-quality", "100", "-define", "webp:lossless=true"],
      ...["-define", "webp:method=6", "webp:-"],
    ],
    { encoding: "buffer" },
  );
  return { at: { x, y }, webp };
};

const kept: Record<string, Point> = JSON.parse(
  await readFile(OFFSETS_FILE, "utf8"),
);
const sources = await Promise.all(
  (await readdir(PARTS_DIR))
    .filter((file) => file.endsWith(".png"))
    .map(async (file) => {
      const path = `${PARTS_DIR}/${file}`;
      return { file, path, size: await sizeOf(path) };
    }),
);
const cropped = sources.filter(({ size }) =>
  size.some((length) => length !== MODEL_SIZE),
);
if (cropped.length > 0) {
  throw new Error(
    `${MODEL_SIZE}px 四方でない PNG は、元の位置が分からない: ${cropped.map(({ file }) => file).join(", ")}`,
  );
}

const trimmed = await Promise.all(
  sources.map(async ({ file, path }) => ({
    path,
    file: file.replace(/\.png$/, ".webp"),
    ...(await trim(path)),
  })),
);
await Promise.all(
  trimmed.map(({ file, webp }) => writeFile(`${PARTS_DIR}/${file}`, webp)),
);
const added = Object.fromEntries(trimmed.map(({ file, at }) => [file, at]));
const offsets = Object.fromEntries(
  Object.entries({ ...kept, ...added }).toSorted(([a], [b]) =>
    a < b ? -1 : 1,
  ),
);
await writeFile(OFFSETS_FILE, `${JSON.stringify(offsets, null, 2)}\n`);
// 切り詰めた位置は元の PNG からしか分からない。書き終えるまで消さない
await Promise.all(trimmed.map(({ path }) => rm(path)));
console.log(`切り詰めて WebP にした画像: ${trimmed.length}`);
