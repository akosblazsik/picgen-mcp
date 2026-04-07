// Tests for config loading.

import { test } from "node:test";
import { strict as assert } from "node:assert";
import { loadConfig } from "../config.js";

function withEnv(patch: Record<string, string | undefined>, fn: () => void): void {
  const prev: Record<string, string | undefined> = {};
  for (const k of Object.keys(patch)) {
    prev[k] = process.env[k];
    if (patch[k] === undefined) delete process.env[k];
    else process.env[k] = patch[k];
  }
  try {
    fn();
  } finally {
    for (const k of Object.keys(prev)) {
      if (prev[k] === undefined) delete process.env[k];
      else process.env[k] = prev[k];
    }
  }
}

test("loadConfig defaults to openai provider and gpt-image-1", () => {
  withEnv(
    {
      OPENAI_API_KEY: "sk-test",
      GEMINI_API_KEY: undefined,
      GOOGLE_API_KEY: undefined,
      MIDJOURNEY_API_KEY: undefined,
      PICGEN_DEFAULT_PROVIDER: undefined,
      PICGEN_OPENAI_MODEL: undefined,
      PICGEN_GEMINI_MODEL: undefined,
      PICGEN_OUTPUT_DIR: undefined,
    },
    () => {
      const cfg = loadConfig({ loadEnvFiles: false });
      assert.equal(cfg.defaultProvider, "openai");
      assert.equal(cfg.defaultOpenAIModel, "gpt-image-1");
      assert.equal(cfg.defaultGeminiModel, "imagen-3.0-generate-002");
      assert.equal(cfg.openaiApiKey, "sk-test");
      assert.equal(cfg.geminiApiKey, undefined);
      assert.match(cfg.outputDir, /picgen$/);
    },
  );
});

test("loadConfig respects PICGEN_DEFAULT_PROVIDER and falls back to GOOGLE_API_KEY", () => {
  withEnv(
    {
      OPENAI_API_KEY: undefined,
      GEMINI_API_KEY: undefined,
      GOOGLE_API_KEY: "google-key",
      PICGEN_DEFAULT_PROVIDER: "gemini",
      PICGEN_OUTPUT_DIR: "/tmp/picgen-test",
    },
    () => {
      const cfg = loadConfig({ loadEnvFiles: false });
      assert.equal(cfg.defaultProvider, "gemini");
      assert.equal(cfg.geminiApiKey, "google-key");
      assert.equal(cfg.outputDir, "/tmp/picgen-test");
    },
  );
});

test("loadConfig rejects unknown provider", () => {
  withEnv(
    {
      OPENAI_API_KEY: "sk-test",
      PICGEN_DEFAULT_PROVIDER: "stable-diffusion",
    },
    () => {
      assert.throws(() => loadConfig({ loadEnvFiles: false }), /PICGEN_DEFAULT_PROVIDER/);
    },
  );
});
