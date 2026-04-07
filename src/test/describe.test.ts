// Tests for the describe capability wiring via a fake provider.
// Does not hit any real network.

import { test } from "node:test";
import { strict as assert } from "node:assert";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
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

class FakeDescribeProvider implements ImageProvider {
  readonly name = "openai" as const;
  readonly capabilities: ProviderCapabilities = {
    generate: false,
    edit: false,
    variation: false,
    describe: true,
    defaultModel: "fake-describe",
    models: ["fake-describe"],
  };
  public lastDescribe?: DescribeOptions;

  async generate(_opts: GenerateOptions): Promise<SavedImage[]> {
    throw new Error("not supported");
  }
  async edit(_opts: EditOptions): Promise<SavedImage[]> {
    throw new Error("not supported");
  }
  async variation(_opts: VariationOptions): Promise<SavedImage[]> {
    throw new Error("not supported");
  }
  async describe(opts: DescribeOptions): Promise<DescribeResult> {
    this.lastDescribe = opts;
    return {
      text: `[caption of ${opts.imagePath}] ${opts.prompt ?? "default"}`,
      model: opts.model ?? "fake-describe",
    };
  }
}

test("FakeDescribeProvider returns a caption and records the request", async () => {
  const dir = await mkdtemp(join(tmpdir(), "picgen-describe-"));
  try {
    const file = join(dir, "cat.png");
    await writeFile(file, "ignored");
    const p = new FakeDescribeProvider();
    const result = await p.describe!({ imagePath: file, prompt: "what is this?" });
    assert.match(result.text, /cat\.png/);
    assert.match(result.text, /what is this/);
    assert.equal(p.lastDescribe?.imagePath, file);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("describe_image tool rejects missing files via assertImageFile", async () => {
  // Exercise the validation path that the tool uses.
  const { assertImageFile } = await import("../util/validate.js");
  await assert.rejects(
    assertImageFile("/definitely/does/not/exist.png", "imagePath"),
    /file not found/,
  );
});
