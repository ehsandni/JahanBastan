// Reuse the existing brand artwork; no new logo or artwork is generated.
import sharp from "sharp";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const source = fileURLToPath(new URL("../public/images/brand/jahan-bastan-logo.png", import.meta.url));
const target = new URL("../public/pwa/", import.meta.url);
await mkdir(target, { recursive: true });
for (const [name, size, content] of [
  ["icon-192.png", 192, 164],
  ["icon-512.png", 512, 436],
  ["icon-maskable-512.png", 512, 288],
  ["apple-touch-icon.png", 180, 152],
]) {
  const padding = (size - content) / 2;
  await sharp(source).resize(content, content).flatten({ background: "#ffffff" })
    .extend({ top: padding, bottom: padding, left: padding, right: padding, background: "#ffffff" })
    .png().toFile(fileURLToPath(new URL(name, target)));
}
