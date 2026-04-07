// list_image_models MCP tool — reports which providers are available and
// what models each one exposes. Useful for clients (and humans) to discover
// what to pass into generate_image.

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { ProviderRegistry } from "../providers/index.js";
import { wrapTool } from "./_wrap.js";

export function registerListModels(server: McpServer, registry: ProviderRegistry): void {
  server.registerTool(
    "list_image_models",
    {
      title: "List image models",
      description: "List configured image-generation providers and their supported models.",
      inputSchema: {},
    },
    wrapTool<Record<string, never>>("list_image_models", async () => {
      const providers = registry.list();
      if (providers.length === 0) {
        return {
          content: [
            {
              type: "text",
              text: "No providers configured. Set OPENAI_API_KEY, GEMINI_API_KEY, or MIDJOURNEY_API_KEY.",
            },
          ],
        };
      }
      const lines = providers.map((p) => {
        const caps: string[] = [];
        if (p.capabilities.generate) caps.push("generate");
        if (p.capabilities.edit) caps.push("edit");
        if (p.capabilities.variation) caps.push("variation");
        if (p.capabilities.describe) caps.push("describe");
        return (
          `- ${p.name} [${caps.join(", ")}] default=${p.capabilities.defaultModel}\n` +
          `    models: ${p.capabilities.models.join(", ")}`
        );
      });
      return {
        content: [
          {
            type: "text",
            text: `Configured image providers:\n${lines.join("\n")}`,
          },
        ],
      };
    }),
  );
}
