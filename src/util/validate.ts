// Pre-flight validation for image inputs.
//
// Called at the tool layer before provider requests, so users get a
// readable error like "file not found: /foo/bar.png" instead of an
// obscure SDK stack trace from the upload path.

import { stat } from "node:fs/promises";
import { extname } from "node:path";

const ALLOWED_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp"]);

export async function assertFileExists(path: string): Promise<void> {
  let st;
  try {
    st = await stat(path);
  } catch (err) {
    throw new Error(
      `file not found: ${path}` +
        (err instanceof Error && err.message ? ` (${err.message})` : ""),
    );
  }
  if (!st.isFile()) {
    throw new Error(`not a regular file: ${path}`);
  }
}

export async function assertImageFile(path: string, label = "image"): Promise<void> {
  await assertFileExists(path);
  const ext = extname(path).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new Error(
      `${label} must be one of ${[...ALLOWED_EXTENSIONS].join(", ")}, got ${ext || "(no extension)"} for ${path}`,
    );
  }
}

export async function assertImageFiles(paths: string[], label = "image"): Promise<void> {
  for (const p of paths) await assertImageFile(p, label);
}
