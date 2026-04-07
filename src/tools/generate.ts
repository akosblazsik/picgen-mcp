// generate_image MCP tool — provider-agnostic text-to-image entry point.

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { ProviderRegistry } from "../providers/index.js";
import type { ProviderName } from "../providers/types.js";
import type { ImageLedger } from "../util/ledger.js";
import { wrapTool } from "./_wrap.js";

const inputShape = {
  prompt: z.string().min(1).describe("The text prompt describing the image to generate."),
  provider: z
    .enum(["openai", "gemini", "midjourney"])
    .optional()
    .describe("Which backend to use. Defaults to PICGEN_DEFAULT_PROVIDER."),
  model: z
    .string()
    .optional()
    .describe("Model id (e.g. gpt-image-1, dall-e-3, imagen-3.0-generate-002)."),
  n: z.number().int().min(1).max(10).optional().describe("Number of images to generate (1-10)."),
  size: z
    .string()
    .optional()
    .describe(
      "OpenAI size like 1024x1024, 1536x1024, 1024x1536, or auto. Ignored by Gemini.",
    ),
  aspectRatio: z
    .string()
    .optional()
    .describe('Imagen aspect ratio like "1:1", "16:9", "9:16". Ignored by OpenAI.'),
  quality: z
    .enum(["low", "medium", "high", "auto", "standard"])
    .optional()
    .describe("OpenAI gpt-image-1 quality preset."),
  background: z
    .enum(["transparent", "opaque", "auto"])
    .optional()
    .describe("OpenAI gpt-image-1 background mode."),
  outputFormat: z
    .enum(["png", "jpeg", "webp"])
    .optional()
    .describe("OpenAI gpt-image-1 only: output format."),
  outputCompression: z
    .number()
    .int()
    .min(0)
    .max(100)
    .optional()
    .describe("OpenAI gpt-image-1 only: 0-100 compression for jpeg/webp."),
  negativePrompt: z
    .string()
    .optional()
    .describe("Imagen-only: things the model should avoid."),
  seed: z.number().int().optional().describe("Imagen-only: deterministic seed."),
};

export function registerGenerateImage(
  server: McpServer,
  registry: ProviderRegistry,
  ledger: ImageLedger,
): void {
  server.registerTool(
    "generate_image",
    {
      title: "Generate image",
      description:
        "Generate one or more images from a text prompt using OpenAI, Gemini/Imagen, or Midjourney. " +
        "Saved files are returned as absolute paths under PICGEN_OUTPUT_DIR.",
      inputSchema: inputShape,
    },
    wrapTool("generate_image", async (args) => {
      const provider = registry.get(args.provider as ProviderName | undefined);
      const saved = await provider.generate({
        prompt: args.prompt,
        model: args.model,
        n: args.n,
        size: args.size,
        aspectRatio: args.aspectRatio,
        quality: args.quality,
        background: args.background,
        outputFormat: args.outputFormat,
        outputCompression: args.outputCompression,
        negativePrompt: args.negativePrompt,
        seed: args.seed,
      });

      for (const s of saved) ledger.record(s, provider.name, args.prompt);

      const lines = saved.map(
        (s, i) => `${i + 1}. ${s.path} (${s.bytes} bytes, ${s.mimeType})`,
      );
      return {
        content: [
          {
            type: "text",
            text:
              `Generated ${saved.length} image${saved.length === 1 ? "" : "s"} via ${provider.name}:\n` +
              lines.join("\n"),
          },
        ],
      };
    }),
  );
}
