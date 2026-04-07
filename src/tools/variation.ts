// generate_image_variation MCP tool — produces variations of a source image.
// Currently OpenAI dall-e-2 only.

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { ProviderRegistry } from "../providers/index.js";
import type { ProviderName } from "../providers/types.js";
import type { ImageLedger } from "../util/ledger.js";
import { assertImageFile } from "../util/validate.js";
import { wrapTool } from "./_wrap.js";

const inputShape = {
  imagePath: z.string().min(1).describe("Absolute path to the source image (PNG, square, <4MB)."),
  provider: z
    .enum(["openai", "gemini", "midjourney"])
    .optional()
    .describe("Provider — only OpenAI supports variations in Phase 2."),
  model: z.string().optional().describe('Model id (defaults to "dall-e-2").'),
  n: z.number().int().min(1).max(10).optional().describe("How many variations to produce."),
  size: z
    .string()
    .optional()
    .describe("256x256, 512x512, or 1024x1024 (dall-e-2)."),
};

export function registerVariation(
  server: McpServer,
  registry: ProviderRegistry,
  ledger: ImageLedger,
): void {
  server.registerTool(
    "generate_image_variation",
    {
      title: "Generate image variation",
      description:
        "Create variations of an existing image using OpenAI dall-e-2. " +
        "The source must be a square PNG under 4MB.",
      inputSchema: inputShape,
    },
    wrapTool("generate_image_variation", async (args) => {
      await assertImageFile(args.imagePath, "imagePath");
      const provider = registry.get(args.provider as ProviderName | undefined);
      if (!provider.variation) {
        throw new Error(
          `Provider "${provider.name}" does not support image variations. Try provider="openai".`,
        );
      }
      const saved = await provider.variation({
        imagePath: args.imagePath,
        model: args.model,
        n: args.n,
        size: args.size,
      });
      for (const s of saved) ledger.record(s, provider.name, `variation:${args.imagePath}`);
      const lines = saved.map(
        (s, i) => `${i + 1}. ${s.path} (${s.bytes} bytes, ${s.mimeType})`,
      );
      return {
        content: [
          {
            type: "text",
            text:
              `Generated ${saved.length} variation${saved.length === 1 ? "" : "s"} via ${provider.name}:\n` +
              lines.join("\n"),
          },
        ],
      };
    }),
  );
}
