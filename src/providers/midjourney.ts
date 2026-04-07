// Midjourney provider — placeholder.
//
// Midjourney has no first-party API SDK. Real integrations route through
// third-party gateways (GoAPI, ImagineAPI, useapi.net, …) or the unofficial
// Discord automation. Phase 1 ships the registration shape so the rest of
// the system stays symmetric, but the implementation throws a clear error
// until a concrete gateway is chosen.

import type { PicgenConfig } from "../config.js";
import type {
  GenerateOptions,
  ImageProvider,
  ProviderCapabilities,
} from "./types.js";
import type { SavedImage } from "../util/save.js";

export class MidjourneyProvider implements ImageProvider {
  readonly name = "midjourney" as const;
  readonly capabilities: ProviderCapabilities = {
    generate: true,
    edit: false,
    variation: false,
    describe: false,
    defaultModel: "midjourney-v6",
    models: ["midjourney-v6", "midjourney-niji-6"],
  };

  constructor(_config: PicgenConfig) {
    // Key is read from config but no client is built yet.
  }

  async generate(_opts: GenerateOptions): Promise<SavedImage[]> {
    throw new Error(
      "Midjourney provider is not implemented yet (Phase 1). " +
        "Pick a gateway (GoAPI / ImagineAPI / useapi.net) and wire it in a follow-up phase.",
    );
  }
}
