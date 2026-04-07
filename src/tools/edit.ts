// edit_image MCP tool — uses an existing image (and optional mask) as the
// basis for an OpenAI gpt-image-1 / dall-e-2 edit.

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { ProviderRegistry } from "../providers/index.js";
import type { ProviderName } from "../providers/types.js";
import type { ImageLedger } from "../util/ledger.js";
import { assertImageFiles, assertImageFile } from "../util/validate.js";
import { wrapTool } from "./_wrap.js";

const inputShape = {
  prompt: z.string().min(1).describe("Edit instructions for the image."),
  imagePaths: z
    .array(z.string().min(1))
    .min(1)
    .describe("Absolute paths to one or more source images."),
  maskPath: z
    .string()
    .optional()
    .describe("Optional mask PNG (transparent regions are repainted)."),
  provider: z
    .enum(["openai", "gemini", "midjourney"])
    .optional()
    .describe("Which backend to use. Only OpenAI supports edit in Phase 1."),
  model: z.string().optional().describe("Model id (defaults to gpt-image-1)."),
  n: z.number().int().min(1).max(10).optional(),
  size: z.string().optional(),
};

export function registerEditImage(
  server: McpServer,
  registry: ProviderRegistry,
  ledger: ImageLedger,
): void {
  server.registerTool(
    "edit_image",
    {
      title: "Edit image",
      description:
        "Edit or extend an existing image using a text prompt. Uses OpenAI gpt-image-1/dall-e-2.",
      inputSchema: inputShape,
    },
    wrapTool("edit_image", async (args) => {
      await assertImageFiles(args.imagePaths, "imagePaths");
      if (args.maskPath) await assertImageFile(args.maskPath, "maskPath");
      const provider = registry.get(args.provider as ProviderName | undefined);
      if (!provider.edit) {
        throw new Error(`Provider "${provider.name}" does not support image editing.`);
      }
      const saved = await provider.edit({
        prompt: args.prompt,
        imagePaths: args.imagePaths,
        maskPath: args.maskPath,
        model: args.model,
        n: args.n,
        size: args.size,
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
              `Edited image via ${provider.name}, produced ${saved.length} result${saved.length === 1 ? "" : "s"}:\n` +
              lines.join("\n"),
          },
        ],
      };
    }),
  );
}
