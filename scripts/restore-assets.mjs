import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceDir = path.join(root, "assets", "images");
const targetDir = path.join(root, "src", "assets");
await mkdir(targetDir, { recursive: true });

const files = (await readdir(sourceDir)).filter((name) => name.endsWith(".webp.b64"));
for (const file of files) {
  const encoded = (await readFile(path.join(sourceDir, file), "utf8")).trim();
  await writeFile(path.join(targetDir, file.slice(0, -4)), Buffer.from(encoded, "base64"));
}
console.log(`Restored ${files.length} WebP images to src/assets/`);
