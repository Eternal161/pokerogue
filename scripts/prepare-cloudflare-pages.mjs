import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distDirectory = path.join(repositoryRoot, "dist");
const imagesDirectory = path.join(distDirectory, "images");
const routesFile = path.join(distDirectory, "_routes.json");

await fs.rm(imagesDirectory, { recursive: true, force: true });

try {
  await fs.access(imagesDirectory);
  throw new Error(`dist/images vẫn tồn tại sau khi xóa: ${imagesDirectory}`);
} catch (error) {
  if (error?.code !== "ENOENT") {
    throw error;
  }
}

await fs.writeFile(
  routesFile,
  `${JSON.stringify({ version: 1, include: ["/images/*"], exclude: [] }, null, 2)}\n`,
  "utf8",
);

let fileCount = 0;
let totalBytes = 0;

async function measureDirectory(directory) {
  for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      await measureDirectory(entryPath);
    } else if (entry.isFile()) {
      fileCount += 1;
      totalBytes += (await fs.stat(entryPath)).size;
    }
  }
}

await measureDirectory(distDirectory);

console.log("Đã xóa dist/images và tạo dist/_routes.json.");
console.log(`Số file còn lại trong dist: ${fileCount}`);
console.log(`Dung lượng còn lại trong dist: ${totalBytes} bytes`);
