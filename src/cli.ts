// Lightweight CLI dispatcher for picgen-mcp.
//
// `picgen-mcp` (or `node dist/index.js`) defaults to MCP stdio mode for
// backwards compatibility with the plugin and the existing Makefile. Any
// other subcommand routes through this file and prints a result to stdout.
//
// Subcommands:
//   serve                                    — start the MCP stdio server (default)
//   generate <prompt> [--provider X] ...     — one-shot text-to-image
//   describe <imagePath> [--prompt X] ...    — caption an existing image
//   find [--query X] [--provider X]          — search the persisted ledger
//   list                                     — list configured providers
//   help                                     — usage text

import { loadConfig } from "./config.js";
import { ProviderRegistry } from "./providers/index.js";
import { ImageLedger } from "./util/ledger.js";
import type { ProviderName } from "./providers/types.js";
import { matchEntries } from "./tools/find.js";

export interface ParsedArgs {
  command: "serve" | "generate" | "describe" | "find" | "list" | "help";
  positional: string[];
  flags: Record<string, string>;
}

const KNOWN_COMMANDS = new Set([
  "serve",
  "generate",
  "describe",
  "find",
  "list",
  "help",
]);

export function parseArgs(argv: string[]): ParsedArgs {
  const args = [...argv];
  const command = (args.shift() ?? "serve") as ParsedArgs["command"];
  if (!KNOWN_COMMANDS.has(command)) {
    return {
      command: "help",
      positional: [],
      flags: { _error: `unknown command: ${command}` },
    };
  }

  const positional: string[] = [];
  const flags: Record<string, string> = {};
  while (args.length) {
    const a = args.shift()!;
    if (a.startsWith("--")) {
      const eq = a.indexOf("=");
      if (eq !== -1) {
        flags[a.slice(2, eq)] = a.slice(eq + 1);
      } else {
        const key = a.slice(2);
        const next = args[0];
        if (next === undefined || next.startsWith("--")) {
          flags[key] = "true";
        } else {
          flags[key] = args.shift()!;
        }
      }
    } else {
      positional.push(a);
    }
  }
  return { command, positional, flags };
}

const HELP_TEXT = `picgen-mcp — image generation MCP server + CLI

Usage:
  picgen-mcp [serve]                       Start the MCP stdio server (default)
  picgen-mcp generate <prompt> [opts]      Generate one image
  picgen-mcp describe <imagePath> [opts]   Describe an existing image
  picgen-mcp find [opts]                   Search the persisted ledger
  picgen-mcp list                          List configured providers
  picgen-mcp help                          Show this help

Common options:
  --provider <openai|gemini|midjourney>    Override the default provider
  --model <id>                             Override the model
  --n <number>                              Number of outputs (generate)
  --size <WxH>                             OpenAI size
  --aspect <ratio>                         Imagen aspect ratio
  --prompt <text>                          describe instruction
  --query <text>                           find substring
  --limit <n>                              find result cap

Environment variables:
  OPENAI_API_KEY, GEMINI_API_KEY, MIDJOURNEY_API_KEY,
  PICGEN_OUTPUT_DIR, PICGEN_DEFAULT_PROVIDER,
  PICGEN_OPENAI_MODEL, PICGEN_GEMINI_MODEL,
  PICGEN_LOG_LEVEL, PICGEN_MAX_CONCURRENCY, PICGEN_LEDGER_FILE
`;

export interface CliDeps {
  /** Defaults to loadConfig — overridable for tests. */
  loadConfig?: typeof loadConfig;
  /** Sink for stdout — overridable for tests. */
  out?: (line: string) => void;
}

function asProvider(value: string | undefined): ProviderName | undefined {
  if (!value) return undefined;
  if (value === "openai" || value === "gemini" || value === "midjourney") return value;
  throw new Error(`Unknown provider: ${value}`);
}

export async function runCli(parsed: ParsedArgs, deps: CliDeps = {}): Promise<number> {
  const out = deps.out ?? ((line) => process.stdout.write(line + "\n"));
  const load = deps.loadConfig ?? loadConfig;

  if (parsed.command === "help") {
    out(HELP_TEXT.trimEnd());
    if (parsed.flags._error) {
      out(`\nError: ${parsed.flags._error}`);
      return 2;
    }
    return 0;
  }

  if (parsed.command === "serve") {
    // Caller is responsible for booting the MCP server — we just signal
    // that this is the serve path.
    return -1;
  }

  const config = load();
  const ledger = new ImageLedger({ persistPath: config.ledgerFile });
  const registry = new ProviderRegistry(config);

  if (parsed.command === "list") {
    const providers = registry.list();
    if (providers.length === 0) {
      out("No providers configured.");
      return 0;
    }
    for (const p of providers) {
      const caps: string[] = [];
      if (p.capabilities.generate) caps.push("generate");
      if (p.capabilities.edit) caps.push("edit");
      if (p.capabilities.variation) caps.push("variation");
      if (p.capabilities.describe) caps.push("describe");
      out(`- ${p.name} [${caps.join(", ")}] default=${p.capabilities.defaultModel}`);
    }
    return 0;
  }

  if (parsed.command === "find") {
    const limit = parseInt(parsed.flags.limit ?? "20", 10);
    const matches = matchEntries(
      ledger.list(),
      parsed.flags.query,
      parsed.flags.provider,
      Number.isFinite(limit) ? limit : 20,
    );
    if (matches.length === 0) {
      out("No matching ledger entries.");
      return 0;
    }
    for (const e of matches) {
      out(`[${e.provider}] ${e.path} — ${e.prompt}`);
    }
    return 0;
  }

  if (parsed.command === "generate") {
    const prompt = parsed.positional.join(" ").trim();
    if (!prompt) {
      out("Error: generate requires a prompt argument.");
      return 2;
    }
    const provider = registry.get(asProvider(parsed.flags.provider));
    const saved = await provider.generate({
      prompt,
      model: parsed.flags.model,
      n: parsed.flags.n ? parseInt(parsed.flags.n, 10) : undefined,
      size: parsed.flags.size,
      aspectRatio: parsed.flags.aspect,
    });
    for (const s of saved) {
      ledger.record(s, provider.name, prompt);
      out(s.path);
    }
    ledger.flushNow();
    return 0;
  }

  if (parsed.command === "describe") {
    const path = parsed.positional[0];
    if (!path) {
      out("Error: describe requires an imagePath argument.");
      return 2;
    }
    const provider = registry.get(asProvider(parsed.flags.provider));
    if (!provider.describe) {
      out(`Error: provider "${provider.name}" does not support describe.`);
      return 1;
    }
    const result = await provider.describe({
      imagePath: path,
      prompt: parsed.flags.prompt,
      model: parsed.flags.model,
    });
    out(result.text);
    return 0;
  }

  out(HELP_TEXT.trimEnd());
  return 0;
}
