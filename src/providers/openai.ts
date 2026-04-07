// OpenAI image generation provider.
//
// Wraps `client.images.generate` and `client.images.edit` for the
// gpt-image-1, dall-e-3, and dall-e-2 models. Both base64 and URL responses
// are normalized into local files via the shared save helpers.

import { createReadStream } from "node:fs";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import OpenAI, { toFile } from "openai";
import type { PicgenConfig } from "../config.js";
import { saveBase64Image, saveUrlImage, type SavedImage } from "../util/save.js";
import { retry } from "../util/retry.js";
import { log } from "../util/log.js";
import type { Limiter } from "../util/limiter.js";
import type { UsageTracker } from "../util/usage.js";
import type {
  DescribeOptions,
  DescribeResult,
  EditOptions,
  GenerateOptions,
  ImageProvider,
  OutputFormat,
  ProviderCapabilities,
  VariationOptions,
} from "./types.js";

const SUPPORTED_MODELS = ["gpt-image-1", "dall-e-3", "dall-e-2"];
const DEFAULT_DESCRIBE_MODEL = "gpt-4o-mini";

const FORMAT_MIME: Record<OutputFormat, string> = {
  png: "image/png",
  jpeg: "image/jpeg",
  webp: "image/webp",
};

const EXT_TO_MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

export class OpenAIProvider implements ImageProvider {
  readonly name = "openai" as const;
  readonly capabilities: ProviderCapabilities;

  private readonly client: OpenAI;
  private readonly defaultModel: string;
  private readonly outputDir: string;
  private readonly limiter: Limiter;
  private readonly usage: UsageTracker;

  constructor(config: PicgenConfig, limiter: Limiter, usage: UsageTracker) {
    if (!config.openaiApiKey) {
      throw new Error("OPENAI_API_KEY is required for the OpenAI provider.");
    }
    this.client = new OpenAI({ apiKey: config.openaiApiKey });
    this.defaultModel = config.defaultOpenAIModel;
    this.outputDir = config.outputDir;
    this.limiter = limiter;
    this.usage = usage;
    this.capabilities = {
      generate: true,
      edit: true,
      variation: true,
      describe: true,
      defaultModel: this.defaultModel,
      models: SUPPORTED_MODELS,
    };
  }

  async generate(opts: GenerateOptions): Promise<SavedImage[]> {
    const model = opts.model ?? this.defaultModel;
    log.debug("openai.generate", { model, n: opts.n ?? 1 });
    const response = await this.limiter.run(() => retry(
      () =>
        this.client.images.generate({
          model,
          prompt: opts.prompt,
          n: opts.n ?? 1,
          ...(opts.size ? { size: opts.size as never } : {}),
          ...(opts.quality ? { quality: opts.quality as never } : {}),
          ...(opts.background ? { background: opts.background } : {}),
          ...(opts.outputFormat ? { output_format: opts.outputFormat as never } : {}),
          ...(opts.outputCompression !== undefined
            ? { output_compression: opts.outputCompression as never }
            : {}),
        }),
      { onRetry: (n, err) => log.warn(`openai.generate retry #${n}`, { err: String(err) }) },
    ));
    this.recordUsage(model, response.usage);
    return await this.persist(response.data ?? [], "openai", opts.outputFormat);
  }

  async edit(opts: EditOptions): Promise<SavedImage[]> {
    if (opts.imagePaths.length === 0) {
      throw new Error("edit_image requires at least one input image path.");
    }
    const model = opts.model ?? this.defaultModel;

    const imageUploads = await Promise.all(
      opts.imagePaths.map((p, i) =>
        toFile(createReadStream(p), `image-${i}.png`, { type: "image/png" }),
      ),
    );

    log.debug("openai.edit", { model, images: opts.imagePaths.length });
    const maskUpload = opts.maskPath
      ? await toFile(createReadStream(opts.maskPath), "mask.png", { type: "image/png" })
      : undefined;
    const response = await this.limiter.run(() => retry(
      () =>
        this.client.images.edit({
          model,
          prompt: opts.prompt,
          image: imageUploads.length === 1 ? imageUploads[0]! : imageUploads,
          n: opts.n ?? 1,
          ...(opts.size ? { size: opts.size as never } : {}),
          ...(opts.outputFormat ? { output_format: opts.outputFormat as never } : {}),
          ...(maskUpload ? { mask: maskUpload } : {}),
        }),
      { onRetry: (n, err) => log.warn(`openai.edit retry #${n}`, { err: String(err) }) },
    ));
    this.recordUsage(model, response.usage);
    return await this.persist(response.data ?? [], "openai-edit", opts.outputFormat);
  }

  async variation(opts: VariationOptions): Promise<SavedImage[]> {
    // Only dall-e-2 supports createVariation today.
    const model = opts.model ?? "dall-e-2";
    log.debug("openai.variation", { model, imagePath: opts.imagePath });
    const upload = await toFile(createReadStream(opts.imagePath), "source.png", {
      type: "image/png",
    });
    const response = await this.limiter.run(() => retry(
      () =>
        this.client.images.createVariation({
          model,
          image: upload,
          n: opts.n ?? 1,
          ...(opts.size ? { size: opts.size as never } : {}),
        }),
      { onRetry: (n, err) => log.warn(`openai.variation retry #${n}`, { err: String(err) }) },
    ));
    return await this.persist(response.data ?? [], "openai-variation");
  }

  async describe(opts: DescribeOptions): Promise<DescribeResult> {
    const model = opts.model ?? DEFAULT_DESCRIBE_MODEL;
    const prompt = opts.prompt ?? "Describe this image in detail.";
    log.debug("openai.describe", { model, imagePath: opts.imagePath });

    const buffer = await readFile(opts.imagePath);
    const mime = EXT_TO_MIME[extname(opts.imagePath).toLowerCase()] ?? "image/png";
    const dataUrl = `data:${mime};base64,${buffer.toString("base64")}`;

    const response = await this.limiter.run(() => retry(
      () =>
        this.client.chat.completions.create({
          model,
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text: prompt },
                { type: "image_url", image_url: { url: dataUrl } },
              ],
            },
          ],
        }),
      { onRetry: (n, err) => log.warn(`openai.describe retry #${n}`, { err: String(err) }) },
    ));

    const text = response.choices[0]?.message?.content ?? "";
    if (!text) {
      throw new Error("OpenAI describe returned an empty response.");
    }
    return { text: typeof text === "string" ? text : JSON.stringify(text), model };
  }

  private recordUsage(
    model: string,
    usage: { input_tokens?: number; output_tokens?: number; total_tokens?: number } | undefined,
  ): void {
    if (!usage) return;
    this.usage.record("openai", model, {
      inputTokens: usage.input_tokens,
      outputTokens: usage.output_tokens,
      totalTokens: usage.total_tokens,
    });
  }

  private async persist(
    items: Array<{ b64_json?: string; url?: string }>,
    prefix: string,
    outputFormat?: OutputFormat,
  ): Promise<SavedImage[]> {
    const mime = outputFormat ? FORMAT_MIME[outputFormat] : "image/png";
    const saved: SavedImage[] = [];
    for (const item of items) {
      if (item.b64_json) {
        saved.push(await saveBase64Image(this.outputDir, item.b64_json, mime, prefix));
      } else if (item.url) {
        saved.push(await saveUrlImage(this.outputDir, item.url, prefix));
      } else {
        throw new Error("OpenAI returned an image entry with neither b64_json nor url.");
      }
    }
    return saved;
  }
}
