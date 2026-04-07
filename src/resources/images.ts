// MCP resources for picgen-mcp.
//
// We expose two resource entry points:
//
//   picgen://images           — a static listing of recent generations
//   picgen://images/{filename} — the bytes of a single generated image
//
// The template form lets clients fetch any image by filename. The list
// callback enumerates the in-memory ledger so clients can browse what was
// generated during this session without scanning the filesystem.

import { readFile } from "node:fs/promises";
import { basename, join, normalize, sep } from "node:path";
import { McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { ImageLedger } from "../util/ledger.js";

export interface RegisterResourcesOptions {
  outputDir: string;
}

function safeJoin(outputDir: string, filename: string): string {
  const cleaned = basename(filename); // strip any path traversal
  const candidate = normalize(join(outputDir, cleaned));
  // Defensive: refuse if normalization escaped outputDir.
  if (!candidate.startsWith(outputDir + sep) && candidate !== outputDir) {
    throw new Error(`Refusing to read outside output directory: ${filename}`);
  }
  return candidate;
}

export function registerImageResources(
  server: McpServer,
  ledger: ImageLedger,
  opts: RegisterResourcesOptions,
): void {
  // Static listing — JSON summary of the ledger.
  server.registerResource(
    "picgen-images-index",
    "picgen://images",
    {
      title: "Generated images (index)",
      description:
        "JSON list of images generated in this session, newest first. " +
        "Each entry has a filename, full path, mime type, byte size, " +
        "creation timestamp, provider, and original prompt.",
      mimeType: "application/json",
    },
    async (uri) => {
      const entries = ledger.list();
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify({ count: entries.length, entries }, null, 2),
          },
        ],
      };
    },
  );

  // Per-image template — returns the file as a base64 blob.
  const template = new ResourceTemplate("picgen://images/{filename}", {
    list: async () => ({
      resources: ledger.list().map((e) => ({
        uri: `picgen://images/${encodeURIComponent(e.filename)}`,
        name: e.filename,
        description: `${e.provider}: ${e.prompt.slice(0, 80)}`,
        mimeType: e.mimeType,
        size: e.bytes,
      })),
    }),
  });

  server.registerResource(
    "picgen-image",
    template,
    {
      title: "Generated image",
      description: "A single generated image, returned as a base64 blob.",
    },
    async (uri, vars) => {
      // vars.filename can be string | string[] depending on the template;
      // for a single-segment template it should always be a string.
      const raw = vars.filename;
      const filename = Array.isArray(raw) ? raw[0]! : raw;
      const decoded = decodeURIComponent(filename);
      const entry = ledger.findByFilename(decoded);
      const path = safeJoin(opts.outputDir, decoded);
      const buffer = await readFile(path);
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: entry?.mimeType ?? "image/png",
            blob: buffer.toString("base64"),
          },
        ],
      };
    },
  );
}

// Exported for tests.
export const __test = { safeJoin };
