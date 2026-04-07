// Small helper that catches thrown errors inside tool callbacks and turns
// them into MCP CallToolResult objects with isError:true. Without this, a
// thrown error inside a tool callback surfaces to the client as a generic
// JSON-RPC error; with it, the client gets a readable text block explaining
// what went wrong.

import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";

export type ToolRunner<Args> = (args: Args) => Promise<CallToolResult>;

export function wrapTool<Args>(
  name: string,
  runner: ToolRunner<Args>,
): ToolRunner<Args> {
  return async (args) => {
    try {
      return await runner(args);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return {
        isError: true,
        content: [
          {
            type: "text",
            text: `${name} failed: ${message}`,
          },
        ],
      };
    }
  };
}
