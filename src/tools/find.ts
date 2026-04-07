// find_images MCP tool — searches the in-memory ledger for prior
// generations matching a query. No network, pure local read.

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { ImageLedger, LedgerEntry } from "../util/ledger.js";
import { wrapTool } from "./_wrap.js";

const inputShape = {
  query: z
    .string()
    .optional()
    .describe("Optional substring to match against the prompt (case-insensitive)."),
  provider: z
    .enum(["openai", "gemini", "midjourney"])
    .optional()
    .describe("Optional provider filter."),
  limit: z
    .number()
    .int()
    .min(1)
    .max(100)
    .optional()
    .describe("Maximum entries to return (default 20)."),
};

export function matchEntries(
  entries: LedgerEntry[],
  query: string | undefined,
  provider: string | undefined,
  limit: number,
): LedgerEntry[] {
  const q = query?.toLowerCase();
  return entries
    .filter((e) => (provider ? e.provider === provider : true))
    .filter((e) => (q ? e.prompt.toLowerCase().includes(q) : true))
    .slice(0, limit);
}

export function registerFindImages(server: McpServer, ledger: ImageLedger): void {
  server.registerTool(
    "find_images",
    {
      title: "Find generated images",
      description:
        "Search the current session's image ledger by prompt substring " +
        "and/or provider. Returns matching entries newest-first.",
      inputSchema: inputShape,
    },
    wrapTool("find_images", async (args) => {
      const limit = args.limit ?? 20;
      const matches = matchEntries(ledger.list(), args.query, args.provider, limit);
      if (matches.length === 0) {
        return {
          content: [
            { type: "text", text: "No matching images in this session's ledger." },
          ],
        };
      }
      const lines = matches.map(
        (e, i) =>
          `${i + 1}. [${e.provider}] ${e.filename} ` +
          `(${e.bytes} bytes, ${e.mimeType}) — ${e.prompt}`,
      );
      return {
        content: [
          {
            type: "text",
            text: `Found ${matches.length} match${matches.length === 1 ? "" : "es"}:\n${lines.join("\n")}`,
          },
        ],
      };
    }),
  );
}
