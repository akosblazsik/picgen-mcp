// Google Imagen / Gemini image generation provider.
//
// Uses @google/genai with an API key (Gemini API path, not Vertex AI).
// The Imagen models return base64 image bytes which we save to disk.

import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { GoogleGenAI } from "@google/genai";
import type { PicgenConfig } from "../config.js";
import { saveBase64Image, type SavedImage } from "../util/save.js";
import { retry } from "../util/retry.js";
import { log } from "../util/log.js";
import type { Limiter } from "../util/limiter.js";
import type {
  DescribeOptions,
  DescribeResult,
  GenerateOptions,
  ImageProvider,
  ProviderCapabilities,
} from "./types.js";

const SUPPORTED_MODELS = [
  "imagen-3.0-generate-002",
  "imagen-3.0-fast-generate-001",
];

const DEFAULT_DESCRIBE_MODEL = "gemini-2.0-flash";

const EXT_TO_MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

export class GeminiProvider implements ImageProvider {
  readonly name = "gemini" as const;
  readonly capabilities: ProviderCapabilities;

  private readonly client: GoogleGenAI;
  private readonly defaultModel: string;
  private readonly outputDir: string;
  private readonly limiter: Limiter;

  constructor(config: PicgenConfig, limiter: Limiter) {
    if (!config.geminiApiKey) {
      throw new Error("GEMINI_API_KEY (or GOOGLE_API_KEY) is required for the Gemini provider.");
    }
    this.client = new GoogleGenAI({ apiKey: config.geminiApiKey });
    this.defaultModel = config.defaultGeminiModel;
    this.outputDir = config.outputDir;
    this.limiter = limiter;
    this.capabilities = {
      generate: true,
      edit: false, // Imagen does not currently expose edit via this SDK path.
      variation: false,
      describe: true,
      defaultModel: this.defaultModel,
      models: SUPPORTED_MODELS,
    };
  }

  async generate(opts: GenerateOptions): Promise<SavedImage[]> {
    const model = opts.model ?? this.defaultModel;
    log.debug("gemini.generate", { model, n: opts.n ?? 1 });
    const response = await this.limiter.run(() => retry(
      () =>
        this.client.models.generateImages({
          model,
          prompt: opts.prompt,
          config: {
            numberOfImages: opts.n ?? 1,
            ...(opts.aspectRatio ? { aspectRatio: opts.aspectRatio } : {}),
            ...(opts.negativePrompt ? { negativePrompt: opts.negativePrompt } : {}),
            ...(opts.seed !== undefined ? { seed: opts.seed } : {}),
          },
        }),
      { onRetry: (n, err) => log.warn(`gemini.generate retry #${n}`, { err: String(err) }) },
    ));

    const images = response.generatedImages ?? [];
    if (images.length === 0) {
      throw new Error("Gemini/Imagen returned no images. Check safety filters or model name.");
    }

    const saved: SavedImage[] = [];
    for (const item of images) {
      const bytes = item.image?.imageBytes;
      if (!bytes) {
        // Imagen may filter content; surface that explicitly.
        if (item.raiFilteredReason) {
          throw new Error(`Gemini/Imagen filtered the image: ${item.raiFilteredReason}`);
        }
        throw new Error("Gemini/Imagen returned an empty image entry.");
      }
      const mime = item.image?.mimeType ?? "image/png";
      saved.push(await saveBase64Image(this.outputDir, bytes, mime, "gemini"));
    }
    return saved;
  }

  async describe(opts: DescribeOptions): Promise<DescribeResult> {
    const model = opts.model ?? DEFAULT_DESCRIBE_MODEL;
    const prompt = opts.prompt ?? "Describe this image in detail.";
    log.debug("gemini.describe", { model, imagePath: opts.imagePath });

    const buffer = await readFile(opts.imagePath);
    const mime = EXT_TO_MIME[extname(opts.imagePath).toLowerCase()] ?? "image/png";
    const base64 = buffer.toString("base64");

    const response = await this.limiter.run(() => retry(
      () =>
        this.client.models.generateContent({
          model,
          contents: [
            {
              role: "user",
              parts: [
                { text: prompt },
                { inlineData: { mimeType: mime, data: base64 } },
              ],
            },
          ],
        }),
      { onRetry: (n, err) => log.warn(`gemini.describe retry #${n}`, { err: String(err) }) },
    ));

    const text = response.text ?? "";
    if (!text) {
      throw new Error("Gemini describe returned an empty response.");
    }
    return { text, model };
  }
}
