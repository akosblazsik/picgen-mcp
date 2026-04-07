---
name: generate-image
description: Use this skill when the user asks to create, generate, render, draw, or visualize an image from a text description. Triggers on phrases like "make an image of", "generate a picture of", "draw me", or "create artwork showing".
---

# Generating images with picgen

This project ships a `picgen` MCP server with these tools:

- `generate_image` — text-to-image. Required: `prompt`. Optional:
  `provider` (`openai` | `gemini` | `midjourney`), `model`, `n`, `size`,
  `aspectRatio`, `quality`, `background`, `outputFormat`,
  `outputCompression`, `negativePrompt`, `seed`.
- `edit_image` — modify an existing image. Required: `prompt`,
  `imagePaths`. Optional: `maskPath`, `provider`, `model`, `n`, `size`.
- `generate_image_variation` — produce variations of a square PNG.
  Required: `imagePath`. Optional: `provider`, `model`, `n`, `size`.
  OpenAI dall-e-2 only.
- `describe_image` — caption/analyze an existing image. Required:
  `imagePath`. Optional: `prompt` (instruction), `provider` (`openai` or
  `gemini`), `model`. Supports OpenAI gpt-4o-mini and Gemini 2.0 Flash.
- `find_images` — search this session's prior generations. Optional:
  `query` (substring of the original prompt), `provider`, `limit`.
- `open_image` — open an image file in the user's default viewer.
  Required: `imagePath`. Detaches immediately.
- `list_image_models` — discover what providers/models are configured.

The server also exposes the resources `picgen://images` (JSON list of
recent generations), `picgen://images/{filename}` (the bytes of a single
image), and `picgen://usage` (per-session token usage by provider/model),
and the prompts `photo_portrait`, `product_shot`, `logo_design` for
building polished generation prompts.

When `PICGEN_LEDGER_FILE` is set the ledger is persisted, so
`find_images` works across server restarts.

## How to use

1. If the user has not specified a provider or model, call
   `list_image_models` first to discover what's available, then pick the
   appropriate default.
2. For text-to-image requests, call `generate_image` with the user's
   prompt. Pass `aspectRatio` (`"1:1"`, `"16:9"`, …) for Imagen, or
   `size` (`"1024x1024"`, `"1536x1024"`, …) for OpenAI.
3. For "edit this image" or "change the background" requests, call
   `edit_image` with absolute paths to the source images. Use `maskPath`
   if the user supplies a mask PNG.
4. The tool returns absolute file paths under `PICGEN_OUTPUT_DIR`. Quote
   them back to the user so they can open the file directly.

## Choosing a provider

- **OpenAI gpt-image-1**: best for photoreal edits, text rendering, and
  precise instructions. Supports `edit_image`.
- **Gemini imagen-3**: strong for stylized art and high-volume generation.
  Generate-only in Phase 1.
- **Midjourney**: not yet implemented in Phase 1.

If the user does not specify, default to whichever provider's API key is
set, preferring the configured `PICGEN_DEFAULT_PROVIDER`.
