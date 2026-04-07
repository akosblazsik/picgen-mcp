// describe_image MCP tool — captions an image using OpenAI vision or Gemini.

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { ProviderRegistry } from "../providers/index.js";
import type { ProviderName } from "../providers/types.js";
import { assertImageFile } from "../util/validate.js";
import { wrapTool } from "./_wrap.js";

const inputShape = {
  imagePath: z.string().min(1).describe("Absolute path to the image to describe."),
  prompt: z
    .string()
    .optional()
    .describe('Optional instruction, e.g. "What mood does this evoke?".'),
  provider: z
    .enum(["openai", "gemini", "midjourney"])
    .optional()
    .describe("Provider. Defaults to the configured default."),
  model: z
    .string()
    .optional()
    .describe("Vision model (e.g. gpt-4o-mini, gemini-2.0-flash)."),
};

export function registerDescribeImage(
  server: McpServer,
  registry: ProviderRegistry,
): void {
  server.registerTool(
    "describe_image",
    {
      title: "Describe image",
      description:
        "Caption or analyze an existing image using a multimodal vision model. " +
        "Returns the generated description as text.",
      inputSchema: inputShape,
    },
    wrapTool("describe_image", async (args) => {
      await assertImageFile(args.imagePath, "imagePath");
      const provider = registry.get(args.provider as ProviderName | undefined);
      if (!provider.describe) {
        throw new Error(
          `Provider "${provider.name}" does not support description. Try provider="openai" or "gemini".`,
        );
      }
      const result = await provider.describe({
        imagePath: args.imagePath,
        prompt: args.prompt,
        model: args.model,
      });
      return {
        content: [
          {
            type: "text",
            text: `[${provider.name}/${result.model}] ${result.text}`,
          },
        ],
      };
    }),
  );
}
