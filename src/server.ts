// MCP server bootstrap. Builds an McpServer and registers all picgen tools
// against the supplied provider registry. Kept transport-agnostic so the
// stdio entry point and any tests can share the same construction.

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { loadConfig, type PicgenConfig } from "./config.js";
import { ProviderRegistry } from "./providers/index.js";
import { registerGenerateImage } from "./tools/generate.js";
import { registerEditImage } from "./tools/edit.js";
import { registerVariation } from "./tools/variation.js";
import { registerDescribeImage } from "./tools/describe.js";
import { registerFindImages } from "./tools/find.js";
import { registerOpenImage } from "./tools/open.js";
import { registerListModels } from "./tools/list_models.js";
import { registerImageResources } from "./resources/images.js";
import { registerUsageResource } from "./resources/usage.js";
import { registerPrompts } from "./prompts/index.js";
import { ImageLedger } from "./util/ledger.js";

export interface BuiltServer {
  server: McpServer;
  registry: ProviderRegistry;
  ledger: ImageLedger;
  config: PicgenConfig;
}

export interface BuildServerOptions {
  /** Override config (useful for tests). */
  config?: PicgenConfig;
  /** Inject a registry directly (useful for tests with fake providers). */
  registry?: ProviderRegistry;
  /** Inject a pre-built ledger (useful for tests). */
  ledger?: ImageLedger;
}

export function buildServer(opts: BuildServerOptions = {}): BuiltServer {
  const config = opts.config ?? loadConfig();
  const registry = opts.registry ?? new ProviderRegistry(config);
  const ledger =
    opts.ledger ??
    new ImageLedger({ persistPath: config.ledgerFile });
  const server = new McpServer({
    name: "picgen-mcp",
    version: "0.1.0",
  });

  registerGenerateImage(server, registry, ledger);
  registerEditImage(server, registry, ledger);
  registerVariation(server, registry, ledger);
  registerDescribeImage(server, registry);
  registerFindImages(server, ledger);
  registerOpenImage(server);
  registerListModels(server, registry);
  registerImageResources(server, ledger, { outputDir: config.outputDir });
  registerUsageResource(server, registry.usage);
  registerPrompts(server);

  // Notify connected clients whenever a new image is recorded so their
  // resource lists stay in sync without polling. Silently no-ops if the
  // server has not yet been connected to a transport.
  ledger.onChange(() => {
    if (server.isConnected()) {
      try {
        server.sendResourceListChanged();
      } catch {
        // Notification failures are not fatal — clients can re-list on demand.
      }
    }
  });

  return { server, registry, ledger, config };
}
