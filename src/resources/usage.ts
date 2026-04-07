// MCP resource exposing the per-session usage report.
//
// Returns a JSON document under picgen://usage with token totals for each
// (provider, model) bucket plus an aggregate. Useful for clients that
// want to surface "tokens used so far" or estimate cost.

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { UsageTracker } from "../util/usage.js";

export function registerUsageResource(server: McpServer, usage: UsageTracker): void {
  server.registerResource(
    "picgen-usage",
    "picgen://usage",
    {
      title: "Token usage report",
      description:
        "Per-session token usage broken down by provider/model. " +
        "OpenAI gpt-image-1 reports tokens on every image response; " +
        "other providers report 0 until they expose usage.",
      mimeType: "application/json",
    },
    async (uri) => {
      const report = usage.report();
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify(report, null, 2),
          },
        ],
      };
    },
  );
}
