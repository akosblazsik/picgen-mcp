// End-to-end test that connects a real MCP Client to buildServer over an
// in-memory transport pair, then exercises the actual JSON-RPC tools/call
// path. This catches contract issues that pure-function tests would miss
// (schema serialization, error envelopes, resource listing).

import { test } from "node:test";
import { strict as assert } from "node:assert";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { buildServer } from "../server.js";
import { ProviderRegistry } from "../providers/index.js";
import { ImageLedger } from "../util/ledger.js";
import type {
  DescribeOptions,
  DescribeResult,
  EditOptions,
  GenerateOptions,
  ImageProvider,
  ProviderCapabilities,
  VariationOptions,
} from "../providers/types.js";
import type { SavedImage } from "../util/save.js";
import type { PicgenConfig } from "../config.js";

class FakeProvider implements ImageProvider {
  readonly name = "openai" as const;
  readonly capabilities: ProviderCapabilities = {
    generate: true,
    edit: true,
    variation: true,
    describe: true,
    defaultModel: "fake",
    models: ["fake"],
  };

  constructor(private readonly outputDir: string) {}

  private fakeSaved(name: string): SavedImage {
    return {
      path: join(this.outputDir, name),
      bytes: 4,
      mimeType: "image/png",
    };
  }

  async generate(_opts: GenerateOptions): Promise<SavedImage[]> {
    return [this.fakeSaved("gen.png")];
  }
  async edit(_opts: EditOptions): Promise<SavedImage[]> {
    return [this.fakeSaved("edit.png")];
  }
  async variation(_opts: VariationOptions): Promise<SavedImage[]> {
    return [this.fakeSaved("var.png")];
  }
  async describe(_opts: DescribeOptions): Promise<DescribeResult> {
    return { text: "a fake caption", model: "fake" };
  }
}

class FakeRegistry extends ProviderRegistry {
  constructor(provider: ImageProvider) {
    super({
      openaiApiKey: undefined,
      geminiApiKey: undefined,
      midjourneyApiKey: undefined,
      outputDir: "/tmp",
      defaultProvider: "openai",
      defaultOpenAIModel: "fake",
      defaultGeminiModel: "fake",
      maxConcurrency: 4,
      ledgerFile: undefined,
    });
    (this as unknown as { providers: Map<string, ImageProvider> }).providers = new Map([
      [provider.name, provider],
    ]);
  }
}

async function buildConnectedClient(): Promise<{
  client: Client;
  ledger: ImageLedger;
  cleanup: () => Promise<void>;
}> {
  const dir = await mkdtemp(join(tmpdir(), "picgen-e2e-"));
  const config: PicgenConfig = {
    openaiApiKey: "sk-fake",
    geminiApiKey: undefined,
    midjourneyApiKey: undefined,
    outputDir: dir,
    defaultProvider: "openai",
    defaultOpenAIModel: "fake",
    defaultGeminiModel: "fake",
    maxConcurrency: 4,
    ledgerFile: undefined,
  };
  const ledger = new ImageLedger();
  const built = buildServer({
    config,
    registry: new FakeRegistry(new FakeProvider(dir)),
    ledger,
  });

  const [serverTransport, clientTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "picgen-test-client", version: "0.1.0" });
  await Promise.all([
    built.server.connect(serverTransport),
    client.connect(clientTransport),
  ]);

  return {
    client,
    ledger,
    cleanup: async () => {
      await client.close();
      await built.server.close();
      await rm(dir, { recursive: true, force: true });
    },
  };
}

test("e2e: client lists all registered tools", async () => {
  const { client, cleanup } = await buildConnectedClient();
  try {
    const result = await client.listTools();
    const names = result.tools.map((t) => t.name).sort();
    assert.deepEqual(names, [
      "describe_image",
      "edit_image",
      "find_images",
      "generate_image",
      "generate_image_variation",
      "list_image_models",
      "open_image",
    ]);
  } finally {
    await cleanup();
  }
});

test("e2e: client calls generate_image and gets a text result", async () => {
  const { client, ledger, cleanup } = await buildConnectedClient();
  try {
    const result = await client.callTool({
      name: "generate_image",
      arguments: { prompt: "a friendly otter" },
    });
    assert.equal(result.isError, undefined);
    const content = result.content as Array<{ type: string; text: string }>;
    assert.equal(content[0]?.type, "text");
    assert.match(content[0]?.text ?? "", /Generated 1 image via openai/);
    assert.equal(ledger.size(), 1);
    assert.equal(ledger.list()[0]?.prompt, "a friendly otter");
  } finally {
    await cleanup();
  }
});

test("e2e: client calls describe_image with a missing file and gets an error envelope", async () => {
  const { client, cleanup } = await buildConnectedClient();
  try {
    const result = await client.callTool({
      name: "describe_image",
      arguments: { imagePath: "/nope/nope.png" },
    });
    assert.equal(result.isError, true);
    const text = (result.content as Array<{ text: string }>)[0]?.text ?? "";
    assert.match(text, /describe_image failed/);
    assert.match(text, /file not found/);
  } finally {
    await cleanup();
  }
});

test("e2e: client lists prompts and resources", async () => {
  const { client, cleanup } = await buildConnectedClient();
  try {
    const prompts = await client.listPrompts();
    const promptNames = prompts.prompts.map((p) => p.name).sort();
    assert.deepEqual(promptNames, ["logo_design", "photo_portrait", "product_shot"]);

    const resources = await client.listResources();
    // Should at least include the static index resource.
    const uris = resources.resources.map((r) => r.uri);
    assert.ok(uris.includes("picgen://images"));
  } finally {
    await cleanup();
  }
});

test("e2e: find_images returns the freshly generated entry", async () => {
  const { client, cleanup } = await buildConnectedClient();
  try {
    await client.callTool({
      name: "generate_image",
      arguments: { prompt: "a regal corgi in a top hat" },
    });
    const result = await client.callTool({
      name: "find_images",
      arguments: { query: "corgi" },
    });
    const text = (result.content as Array<{ text: string }>)[0]?.text ?? "";
    assert.match(text, /Found 1 match/);
    assert.match(text, /corgi/);
  } finally {
    await cleanup();
  }
});
