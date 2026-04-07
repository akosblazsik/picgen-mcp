// Provider registry. Each provider is registered lazily based on which
// API keys are present, so the server still boots if only one is configured.

import type { PicgenConfig } from "../config.js";
import { Limiter } from "../util/limiter.js";
import { UsageTracker } from "../util/usage.js";
import { OpenAIProvider } from "./openai.js";
import { GeminiProvider } from "./gemini.js";
import { MidjourneyProvider } from "./midjourney.js";
import type { ImageProvider, ProviderName } from "./types.js";

export class ProviderRegistry {
  private readonly providers = new Map<ProviderName, ImageProvider>();
  private readonly defaultName: ProviderName;
  readonly usage: UsageTracker;

  constructor(config: PicgenConfig, usage?: UsageTracker) {
    this.usage = usage ?? new UsageTracker();
    const limiter = new Limiter(config.maxConcurrency);
    if (config.openaiApiKey) {
      this.providers.set("openai", new OpenAIProvider(config, limiter, this.usage));
    }
    if (config.geminiApiKey) {
      this.providers.set("gemini", new GeminiProvider(config, limiter));
    }
    if (config.midjourneyApiKey) {
      this.providers.set("midjourney", new MidjourneyProvider(config));
    }
    this.defaultName = config.defaultProvider;
  }

  has(name: ProviderName): boolean {
    return this.providers.has(name);
  }

  list(): ImageProvider[] {
    return [...this.providers.values()];
  }

  get(name?: ProviderName): ImageProvider {
    const target = name ?? this.defaultName;
    const p = this.providers.get(target);
    if (!p) {
      const available = [...this.providers.keys()];
      if (available.length === 0) {
        throw new Error(
          "No image providers configured. Set OPENAI_API_KEY, GEMINI_API_KEY, " +
            "or MIDJOURNEY_API_KEY before launching picgen-mcp.",
        );
      }
      throw new Error(
        `Provider "${target}" is not configured. Available: ${available.join(", ")}.`,
      );
    }
    return p;
  }
}
