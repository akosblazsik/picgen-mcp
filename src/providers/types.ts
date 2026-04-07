// Provider abstraction shared by all image generation backends.
//
// Each backend (OpenAI, Gemini/Imagen, Midjourney) implements this same
// interface, so the MCP tools above only ever speak the common shape.

import type { SavedImage } from "../util/save.js";

export type ProviderName = "openai" | "gemini" | "midjourney";

export type OutputFormat = "png" | "jpeg" | "webp";

export interface GenerateOptions {
  prompt: string;
  model?: string;
  size?: string;        // e.g. "1024x1024" or "1536x1024"
  aspectRatio?: string; // e.g. "1:1", "16:9" — used by Imagen
  n?: number;
  quality?: "low" | "medium" | "high" | "auto" | "standard";
  background?: "transparent" | "opaque" | "auto";
  outputFormat?: OutputFormat;
  outputCompression?: number; // 0-100, jpeg/webp only
  negativePrompt?: string;
  seed?: number;
}

export interface EditOptions {
  prompt: string;
  imagePaths: string[];
  maskPath?: string;
  model?: string;
  size?: string;
  n?: number;
  outputFormat?: OutputFormat;
}

export interface VariationOptions {
  imagePath: string;
  model?: string;
  n?: number;
  size?: string;
}

export interface DescribeOptions {
  imagePath: string;
  prompt?: string; // e.g. "Describe the mood of this photo"
  model?: string;
}

export interface DescribeResult {
  text: string;
  model: string;
}

export interface ProviderCapabilities {
  generate: boolean;
  edit: boolean;
  variation: boolean;
  describe: boolean;
  defaultModel: string;
  models: string[];
}

export interface ImageProvider {
  readonly name: ProviderName;
  readonly capabilities: ProviderCapabilities;
  generate(opts: GenerateOptions): Promise<SavedImage[]>;
  edit?(opts: EditOptions): Promise<SavedImage[]>;
  variation?(opts: VariationOptions): Promise<SavedImage[]>;
  describe?(opts: DescribeOptions): Promise<DescribeResult>;
}
