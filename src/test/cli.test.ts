// Tests for the CLI argv parser and dispatcher.

import { test } from "node:test";
import { strict as assert } from "node:assert";
import { parseArgs, runCli } from "../cli.js";
import type { PicgenConfig } from "../config.js";

function makeConfig(overrides: Partial<PicgenConfig> = {}): PicgenConfig {
  return {
    openaiApiKey: undefined,
    geminiApiKey: undefined,
    midjourneyApiKey: undefined,
    outputDir: "/tmp/picgen-cli-test",
    defaultProvider: "openai",
    defaultOpenAIModel: "gpt-image-1",
    defaultGeminiModel: "imagen-3.0-generate-002",
    maxConcurrency: 4,
    ledgerFile: undefined,
    ...overrides,
  };
}

test("parseArgs defaults to serve when no args", () => {
  const p = parseArgs([]);
  assert.equal(p.command, "serve");
  assert.deepEqual(p.positional, []);
  assert.deepEqual(p.flags, {});
});

test("parseArgs picks up subcommand and positional args", () => {
  const p = parseArgs(["generate", "a", "happy", "robot"]);
  assert.equal(p.command, "generate");
  assert.deepEqual(p.positional, ["a", "happy", "robot"]);
});

test("parseArgs handles --flag value pairs", () => {
  const p = parseArgs(["generate", "robot", "--provider", "gemini", "--n", "3"]);
  assert.equal(p.flags.provider, "gemini");
  assert.equal(p.flags.n, "3");
  assert.deepEqual(p.positional, ["robot"]);
});

test("parseArgs handles --flag=value form", () => {
  const p = parseArgs(["generate", "robot", "--provider=gemini", "--n=3"]);
  assert.equal(p.flags.provider, "gemini");
  assert.equal(p.flags.n, "3");
});

test("parseArgs treats bare --flag as boolean true", () => {
  const p = parseArgs(["find", "--query", "x", "--verbose"]);
  assert.equal(p.flags.verbose, "true");
});

test("parseArgs reports unknown commands as help+error", () => {
  const p = parseArgs(["frobnicate"]);
  assert.equal(p.command, "help");
  assert.match(p.flags._error ?? "", /unknown command/);
});

test("runCli serve returns -1 (caller boots MCP server)", async () => {
  const lines: string[] = [];
  const code = await runCli(parseArgs(["serve"]), {
    out: (l) => lines.push(l),
    loadConfig: () => makeConfig(),
  });
  assert.equal(code, -1);
});

test("runCli list shows configured providers", async () => {
  const lines: string[] = [];
  const code = await runCli(parseArgs(["list"]), {
    out: (l) => lines.push(l),
    loadConfig: () => makeConfig({ openaiApiKey: "sk-fake" }),
  });
  assert.equal(code, 0);
  assert.equal(lines.length, 1);
  assert.match(lines[0]!, /openai/);
});

test("runCli list reports nothing when nothing configured", async () => {
  const lines: string[] = [];
  await runCli(parseArgs(["list"]), {
    out: (l) => lines.push(l),
    loadConfig: () => makeConfig(),
  });
  assert.deepEqual(lines, ["No providers configured."]);
});

test("runCli generate without prompt errors out", async () => {
  const lines: string[] = [];
  const code = await runCli(parseArgs(["generate"]), {
    out: (l) => lines.push(l),
    loadConfig: () => makeConfig({ openaiApiKey: "sk-fake" }),
  });
  assert.equal(code, 2);
  assert.match(lines.join("\n"), /requires a prompt/);
});

test("runCli help prints usage", async () => {
  const lines: string[] = [];
  const code = await runCli(parseArgs(["help"]), {
    out: (l) => lines.push(l),
    loadConfig: () => makeConfig(),
  });
  assert.equal(code, 0);
  assert.match(lines.join("\n"), /Usage:/);
});

test("runCli help on unknown command prints error and exits 2", async () => {
  const lines: string[] = [];
  const code = await runCli(parseArgs(["frobnicate"]), {
    out: (l) => lines.push(l),
    loadConfig: () => makeConfig(),
  });
  assert.equal(code, 2);
  assert.match(lines.join("\n"), /Error: unknown command/);
});

test("runCli find with empty ledger reports nothing", async () => {
  const lines: string[] = [];
  const code = await runCli(parseArgs(["find", "--query", "cat"]), {
    out: (l) => lines.push(l),
    loadConfig: () => makeConfig(),
  });
  assert.equal(code, 0);
  assert.deepEqual(lines, ["No matching ledger entries."]);
});
