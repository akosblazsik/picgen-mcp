// File-output helper for picgen-mcp.
//
// Providers return either base64 image bytes or a remote URL. We normalize
// both to a file on disk so the MCP client can simply reference a path.

import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const EXT_BY_MIME: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

export interface SavedImage {
  path: string;
  bytes: number;
  mimeType: string;
}

function extFor(mimeType: string | undefined): string {
  if (!mimeType) return "png";
  return EXT_BY_MIME[mimeType.toLowerCase()] ?? "png";
}

function timestampSlug(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-` +
    `${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}-` +
    `${Math.floor(Math.random() * 1e6)
      .toString(36)
      .padStart(4, "0")}`
  );
}

async function ensureDir(dir: string): Promise<void> {
  await mkdir(dir, { recursive: true });
}

export async function saveBase64Image(
  outputDir: string,
  base64: string,
  mimeType: string,
  prefix: string,
): Promise<SavedImage> {
  await ensureDir(outputDir);
  const ext = extFor(mimeType);
  const filename = `${prefix}-${timestampSlug()}.${ext}`;
  const filePath = join(outputDir, filename);
  const buffer = Buffer.from(base64, "base64");
  await writeFile(filePath, buffer);
  return { path: filePath, bytes: buffer.byteLength, mimeType };
}

export async function saveUrlImage(
  outputDir: string,
  url: string,
  prefix: string,
): Promise<SavedImage> {
  await ensureDir(outputDir);
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to download image (${res.status} ${res.statusText}): ${url}`);
  }
  const mimeType = res.headers.get("content-type") ?? "image/png";
  const arrayBuf = await res.arrayBuffer();
  const buffer = Buffer.from(arrayBuf);
  const ext = extFor(mimeType);
  const filename = `${prefix}-${timestampSlug()}.${ext}`;
  const filePath = join(outputDir, filename);
  await writeFile(filePath, buffer);
  return { path: filePath, bytes: buffer.byteLength, mimeType };
}

// Exported only for tests.
export const __test = { extFor, timestampSlug };
