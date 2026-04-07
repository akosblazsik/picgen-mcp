// Tests for the provider registry routing.

import { test } from "node:test";
import { strict as assert } from "node:assert";
import { ProviderRegistry } from "../providers/index.js";
import type { PicgenConfig } from "../config.js";

function makeConfig(overrides: Partial<PicgenConfig> = {}): PicgenConfig {
  return {
    openaiApiKey: undefined,
    geminiApiKey: undefined,
    midjourneyApiKey: undefined,
    outputDir: "/tmp/picgen-test",
    defaultProvider: "openai",
    defaultOpenAIModel: "gpt-image-1",
    defaultGeminiModel: "imagen-3.0-generate-002",
    maxConcurrency: 4,
    ledgerFile: undefined,
    ...overrides,
  };
}

test("registry returns the default provider when none specified", () => {
  const registry = new ProviderRegistry(makeConfig({ openaiApiKey: "sk-test" }));
  const provider = registry.get();
  assert.equal(provider.name, "openai");
});

test("registry routes by explicit provider name", () => {
  const registry = new ProviderRegistry(
    makeConfig({
      openaiApiKey: "sk-test",
      geminiApiKey: "gem-test",
      defaultProvider: "openai",
    }),
  );
  assert.equal(registry.get("gemini").name, "gemini");
  assert.equal(registry.get("openai").name, "openai");
});

test("registry throws a helpful error when nothing is configured", () => {
  const registry = new ProviderRegistry(makeConfig());
  assert.throws(() => registry.get(), /No image providers configured/);
});

test("registry throws when requested provider is missing", () => {
  const registry = new ProviderRegistry(makeConfig({ openaiApiKey: "sk-test" }));
  assert.throws(() => registry.get("gemini"), /not configured/);
});

test("registry list returns only the configured providers", () => {
  const registry = new ProviderRegistry(
    makeConfig({
      openaiApiKey: "sk-test",
      midjourneyApiKey: "mj-test",
    }),
  );
  const names = registry.list().map((p) => p.name).sort();
  assert.deepEqual(names, ["midjourney", "openai"]);
});
