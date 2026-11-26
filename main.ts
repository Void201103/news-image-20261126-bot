#!/usr/bin/env node
// news-image-20261126 — "THE WORLD" front page, Thursday 26 November 2026.
//
// This program ships one file: entry.png, the finished front page that sums
// up the day's world news in a single image. The page carries six stories:
//
//   1. 490,334 Russian war dead — leaked Rosstat figures on the Ukraine toll.
//   2. Pakistan's first astronaut — Zeeshan Ali boards China's Tiangong.
//   3. North Korea expels the Swiss envoy — Pyongyang shuts the mission.
//   4. The US Attorney General dodges questions on a Nvidia probe.
//   5. Cartagena hostages freed — troops storm a supermarket, 20 freed.
//   6. Chess Game 3 today — Gukesh v Sindarov, 1-1, Geneva.
//
// The image itself is the entry; this script only validates it and copies it
// byte-for-byte into the output directory the harness provides. It uses the
// Node 22 standard library only — no dependencies, no network, no edits to
// the picture.
//
// Usage: MAKEFUN_OUTPUT_DIR=out node main.ts   (defaults to /output)
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const MAX_FILE_BYTES = 1024 * 1024; // 1 MiB cap from the competition rules
const MAX_SIDE_PX = 1024; // neither side of the picture may exceed 1024 px

function die(message) {
  console.error(`news-image-20261126: ${message}`);
  process.exit(1);
}

function sha256Hex(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

// Walk the JPEG marker stream until a Start Of Frame segment and read the
// dimensions it carries. Returns { width, height } or exits on bad data.
function jpegDimensions(bytes) {
  let at = 2; // skip the SOI marker (FF D8)
  while (at + 9 <= bytes.length) {
    if (bytes[at] !== 0xff) die("corrupt JPEG: expected a marker");
    const marker = bytes[at + 1];
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      at += 2; // standalone markers carry no length field
      continue;
    }
    const segmentLength = bytes.readUInt16BE(at + 2);
    const isFrame =
      marker >= 0xc0 &&
      marker <= 0xcf &&
      marker !== 0xc4 && // DHT: Huffman table, not a frame
      marker !== 0xc8 && // JPG: reserved, not a frame
      marker !== 0xcc; // DAC: arithmetic coding, not a frame
    if (isFrame) {
      return {
        height: bytes.readUInt16BE(at + 5),
        width: bytes.readUInt16BE(at + 7),
      };
    }
    at += 2 + segmentLength;
  }
  die("corrupt JPEG: no Start Of Frame segment found");
}

const scriptDir = dirname(fileURLToPath(import.meta.url));
const sourcePath = join(scriptDir, "entry.png");
const outputDir = resolve(process.env.MAKEFUN_OUTPUT_DIR || "/output");

if (outputDir === resolve(scriptDir)) {
  die("refusing to write the output over the source directory");
}
if (!existsSync(sourcePath)) die(`missing source image: ${sourcePath}`);

const picture = readFileSync(sourcePath);
if (picture.length > MAX_FILE_BYTES) {
  die(`source image is ${picture.length} bytes, over the 1 MiB cap`);
}
if (picture[0] !== 0xff || picture[1] !== 0xd8 || picture[2] !== 0xff) {
  die("source image is not a JPEG (expected FF D8 FF magic bytes)");
}
const { width, height } = jpegDimensions(picture);
if (width <= 0 || height <= 0 || width > MAX_SIDE_PX || height > MAX_SIDE_PX) {
  die(`unexpected dimensions ${width}x${height}; each side must be 1-1024 px`);
}

const digest = sha256Hex(picture);
mkdirSync(outputDir, { recursive: true });
const destination = join(outputDir, "entry.png");
writeFileSync(destination, picture);

// Read the copy back and confirm it is byte-identical before reporting.
const written = readFileSync(destination);
if (written.length !== picture.length || sha256Hex(written) !== digest) {
  die("verification failed: written copy differs from the source image");
}
console.log(
  `wrote ${destination} ${width}x${height} ${picture.length} bytes sha256=${digest}`,
);
