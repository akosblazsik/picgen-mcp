#!/usr/bin/env node
// picgen-mcp entry point.
//
// Defaults to MCP stdio mode (backwards compatible with the plugin and
// existing Makefile targets). If the first CLI arg is a known non-serve
// subcommand, the CLI dispatcher in cli.ts handles it instead.

import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { buildServer } from "./server.js";
import { parseArgs, runCli } from "./cli.js";

async function main(): Promise<void> {
  const parsed = parseArgs(process.argv.slice(2));

  if (parsed.command !== "serve") {
    const code = await runCli(parsed);
    if (code >= 0) {
      process.exit(code);
    }
    // code < 0 falls through to serve mode (shouldn't happen for non-serve).
  }

  const { server, ledger } = buildServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);

  // Flush the ledger on shutdown so any pending writes hit disk.
  const shutdown = () => {
    try {
      ledger.flushNow();
    } catch {
      // best effort
    }
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
  process.on("beforeExit", shutdown);
}

main().catch((err) => {
  process.stderr.write(
    `picgen-mcp failed to start: ${err instanceof Error ? err.stack ?? err.message : String(err)}\n`,
  );
  process.exit(1);
});
