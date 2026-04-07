// picgen-mcp configuration
//
// Pulled from environment so the server can be launched from Claude Code
// without any code changes. All keys are optional individually — a provider
// is only registered if its key is present, so the server still boots when
// only one of OpenAI / Gemini is configured.
//
// loadConfig() also opportunistically loads .env.local / .env from the
// project root (and from PICGEN_ENV_FILE) so users don't have to duplicate
// API keys into Claude Desktop's JSON config.

import { homedir } from "node:os";
import { join } from "node:path";
import { loadEnvFiles } from "./util/env.js";

export interface PicgenConfig {
  openaiApiKey: string | undefined;
  geminiApiKey: string | undefined;
  midjourneyApiKey: string | undefined;
  outputDir: string;
  defaultProvider: "openai" | "gemini" | "midjourney";
  defaultOpenAIModel: string;
  defaultGeminiModel: string;
  maxConcurrency: number;
  ledgerFile: string | undefined;
}

function envOr(name: string, fallback: string): string {
  const v = process.env[name];
  return v && v.length > 0 ? v : fallback;
}

export interface LoadConfigOptions {
  /** When false, skip .env.local / .env discovery (used by tests). */
  loadEnvFiles?: boolean;
}

export function loadConfig(opts: LoadConfigOptions = {}): PicgenConfig {
  // Pull in .env.local / .env before reading any variables, unless the
  // caller (typically a test) opts out.
  if (opts.loadEnvFiles !== false) loadEnvFiles();

  const defaultProviderRaw = envOr("PICGEN_DEFAULT_PROVIDER", "openai").toLowerCase();
  if (
    defaultProviderRaw !== "openai" &&
    defaultProviderRaw !== "gemini" &&
    defaultProviderRaw !== "midjourney"
  ) {
    throw new Error(
      `PICGEN_DEFAULT_PROVIDER must be one of openai|gemini|midjourney, got: ${defaultProviderRaw}`,
    );
  }

  const maxConcurrencyRaw = process.env.PICGEN_MAX_CONCURRENCY;
  const maxConcurrency = maxConcurrencyRaw ? parseInt(maxConcurrencyRaw, 10) : 4;
  if (!Number.isFinite(maxConcurrency) || maxConcurrency < 1) {
    throw new Error(
      `PICGEN_MAX_CONCURRENCY must be a positive integer, got: ${maxConcurrencyRaw}`,
    );
  }

  return {
    openaiApiKey: process.env.OPENAI_API_KEY,
    geminiApiKey: process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY,
    midjourneyApiKey: process.env.MIDJOURNEY_API_KEY,
    outputDir: envOr("PICGEN_OUTPUT_DIR", join(homedir(), "Pictures", "picgen")),
    defaultProvider: defaultProviderRaw,
    defaultOpenAIModel: envOr("PICGEN_OPENAI_MODEL", "gpt-image-1"),
    defaultGeminiModel: envOr("PICGEN_GEMINI_MODEL", "imagen-3.0-generate-002"),
    maxConcurrency,
    ledgerFile: process.env.PICGEN_LEDGER_FILE && process.env.PICGEN_LEDGER_FILE.length > 0
      ? process.env.PICGEN_LEDGER_FILE
      : undefined,
  };
}
