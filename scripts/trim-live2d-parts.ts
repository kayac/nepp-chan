import { execFile } from "node:child_process";
import { readdir, readFile, writeFile } from "node:fs/promises";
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

const isFull = async (path: string) => {
  const [width, height] = numbersFrom(
    await magick(path, "-format", "%w %h", "info:"),
  );
  return width === MODEL_SIZE && height === MODEL_SIZE;
};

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
  const { stdout: png } = await run(
    "magick",
    [
      path,
      ...["-crop", `${width}x${height}+${x}+${y}`, "+repage", "-strip"],
      ...["-depth", "8", "-define", "png:color-type=6", "png:-"],
    ],
    { encoding: "buffer" },
  );
  return { at: { x, y }, png };
};

const kept: Record<string, Point> = JSON.parse(
  await readFile(OFFSETS_FILE, "utf8"),
);
const files = (await readdir(PARTS_DIR))
  .filter((file) => file.endsWith(".png"))
  .toSorted();
const parts = await Promise.all(
  files.map(async (file) => {
    const path = `${PARTS_DIR}/${file}`;
    return { file, path, full: await isFull(path) };
  }),
);
const unknown = parts.filter(({ file, full }) => !full && !(file in kept));
if (unknown.length > 0) {
  throw new Error(
    `${MODEL_SIZE}px 四方でなく、位置も一覧に無い画像がある。写し元の画像を置き直す: ${unknown.map(({ file }) => file).join(", ")}`,
  );
}

const trimmed = await Promise.all(
  parts.map(async (part) => ({
    ...part,
    ...(part.full ? await trim(part.path) : { at: kept[part.file] }),
  })),
);
await Promise.all(trimmed.map(({ path, png }) => png && writeFile(path, png)));
const offsets = Object.fromEntries(trimmed.map(({ file, at }) => [file, at]));
await writeFile(OFFSETS_FILE, `${JSON.stringify(offsets, null, 2)}\n`);
console.log(
  `切り詰めた画像: ${parts.filter(({ full }) => full).length} / ${parts.length}`,
);
