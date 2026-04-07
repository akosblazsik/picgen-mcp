# MCP tools reference

picgen-mcp registers seven tools, three resources, and three prompts on
the MCP server. This page documents each tool's input schema, behavior,
and example call.

All tool errors are wrapped in MCP `isError: true` content blocks
rather than thrown — clients see a readable text message instead of a
JSON-RPC failure.

## `generate_image`

Generate one or more images from a text prompt.

### Inputs

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `prompt` | string | yes | Text description of the image |
| `provider` | `openai` \| `gemini` \| `midjourney` | no | Defaults to `PICGEN_DEFAULT_PROVIDER` |
| `model` | string | no | e.g. `gpt-image-1`, `dall-e-3`, `imagen-3.0-generate-002` |
| `n` | int 1-10 | no | Number of images. dall-e-3 only supports 1 |
| `size` | string | no | OpenAI sizes: `1024x1024`, `1536x1024`, `1024x1536`, `auto` |
| `aspectRatio` | string | no | Imagen aspect ratios: `1:1`, `16:9`, `9:16`, etc. |
| `quality` | `low` \| `medium` \| `high` \| `auto` \| `standard` | no | OpenAI gpt-image-1 only |
| `background` | `transparent` \| `opaque` \| `auto` | no | OpenAI gpt-image-1 only |
| `outputFormat` | `png` \| `jpeg` \| `webp` | no | OpenAI gpt-image-1 only |
| `outputCompression` | int 0-100 | no | OpenAI gpt-image-1, jpeg/webp only |
| `negativePrompt` | string | no | Imagen only |
| `seed` | int | no | Imagen only, deterministic generation |

### Output

A text content block listing the absolute path of every saved image:

```text
Generated 1 image via openai:
1. /Users/you/Pictures/picgen/openai-20260407-153012-3a4b.png (1483921 bytes, image/png)
```

Every saved image is also added to the in-memory ledger so it shows up
in `find_images`, the `picgen://images` resource, and (if
`PICGEN_LEDGER_FILE` is set) survives restarts.

### Example

```jsonc
{
  "name": "generate_image",
  "arguments": {
    "prompt": "a watercolor fox reading a book by candlelight",
    "model": "gpt-image-1",
    "size": "1024x1024",
    "background": "transparent",
    "outputFormat": "png"
  }
}
```

---

## `edit_image`

Edit or extend an existing image using a text prompt. OpenAI
`gpt-image-1` and `dall-e-2` only.

### Inputs

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `prompt` | string | yes | Edit instruction |
| `imagePaths` | string[] | yes | Absolute paths to one or more source images. dall-e-2 accepts only one |
| `maskPath` | string | no | PNG with transparent regions where the edit should apply |
| `provider` | `openai` \| `gemini` \| `midjourney` | no | Only OpenAI supports edit |
| `model` | string | no | Defaults to `gpt-image-1` |
| `n` | int 1-10 | no |  |
| `size` | string | no |  |

### Notes

- All input paths are validated before any network call. Missing files
  fail with `file not found: …` instead of an SDK stack trace.
- Only `.png`, `.jpg`, `.jpeg`, and `.webp` extensions are accepted.

### Example

```jsonc
{
  "name": "edit_image",
  "arguments": {
    "prompt": "replace the sky with a starfield",
    "imagePaths": ["/Users/you/Pictures/picgen/photo.png"],
    "maskPath": "/Users/you/Pictures/picgen/sky-mask.png"
  }
}
```

---

## `generate_image_variation`

Produce variations of a square PNG. OpenAI `dall-e-2` only.

### Inputs

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `imagePath` | string | yes | Absolute path to a **square** PNG, `< 4 MB` |
| `provider` | `openai` \| `gemini` \| `midjourney` | no | Only OpenAI |
| `model` | string | no | Defaults to `dall-e-2` |
| `n` | int 1-10 | no |  |
| `size` | string | no | `256x256`, `512x512`, or `1024x1024` |

### Example

```jsonc
{
  "name": "generate_image_variation",
  "arguments": {
    "imagePath": "/Users/you/Pictures/picgen/openai-20260407-153012-3a4b.png",
    "n": 4,
    "size": "1024x1024"
  }
}
```

---

## `describe_image`

Caption or analyze an existing image using a multimodal vision model.
OpenAI `gpt-4o-mini` or Gemini `gemini-2.0-flash`.

### Inputs

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `imagePath` | string | yes | Absolute path to the image |
| `prompt` | string | no | Custom instruction. Defaults to `"Describe this image in detail."` |
| `provider` | `openai` \| `gemini` \| `midjourney` | no | Only OpenAI and Gemini |
| `model` | string | no | Vision model id |

### Output

```text
[openai/gpt-4o-mini] A close-up of a small red fox curled on a wooden
desk, illuminated by a single beeswax candle. The fox is reading an
open leather-bound book...
```

### Example

```jsonc
{
  "name": "describe_image",
  "arguments": {
    "imagePath": "/Users/you/Pictures/photo.jpg",
    "prompt": "What mood does this image evoke?",
    "provider": "gemini"
  }
}
```

---

## `find_images`

Search the in-memory ledger of images this server has generated. With
`PICGEN_LEDGER_FILE` set, the ledger persists across restarts so you
can search prior sessions too.

### Inputs

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `query` | string | no | Substring to match against the original prompt (case-insensitive) |
| `provider` | `openai` \| `gemini` \| `midjourney` | no | Filter by provider |
| `limit` | int 1-100 | no | Default 20 |

### Output

```text
Found 2 matches:
1. [openai] openai-20260407-153012-3a4b.png (1483921 bytes, image/png) — a watercolor fox reading a book by candlelight
2. [gemini] gemini-20260407-160030-9a08.png (812340 bytes, image/png) — a watercolor fox in a forest
```

Returns `"No matching images in this session's ledger."` when nothing
matches.

### Example

```jsonc
{ "name": "find_images", "arguments": { "query": "fox" } }
```

---

## `open_image`

Open an image file in the host OS's default image viewer. Detaches
immediately so the MCP server isn't blocked.

| OS | Command |
| --- | --- |
| macOS | `open <path>` |
| Linux | `xdg-open <path>` |
| Windows | `cmd /c start "" <path>` |

### Inputs

| Field | Type | Required |
| --- | --- | --- |
| `imagePath` | string | yes |

### Example

```jsonc
{
  "name": "open_image",
  "arguments": {
    "imagePath": "/Users/you/Pictures/picgen/openai-20260407-153012-3a4b.png"
  }
}
```

---

## `list_image_models`

List configured providers and the models each one exposes. No inputs.

### Output

```text
Configured image providers:
- openai [generate, edit, variation, describe] default=gpt-image-1
    models: gpt-image-1, dall-e-3, dall-e-2
- gemini [generate, describe] default=imagen-3.0-generate-002
    models: imagen-3.0-generate-002, imagen-3.0-fast-generate-001
```

Useful as a discovery call before deciding which provider/model to use.

---

## Resources

picgen also exposes three MCP resources.

### `picgen://images`

JSON listing of every image generated in the current session, newest
first. Contents:

```json
{
  "count": 2,
  "entries": [
    {
      "filename": "openai-...png",
      "path": "/abs/path/openai-...png",
      "mimeType": "image/png",
      "bytes": 1483921,
      "createdAt": "2026-04-07T15:30:12.000Z",
      "provider": "openai",
      "prompt": "a watercolor fox reading a book by candlelight"
    }
  ]
}
```

### `picgen://images/{filename}`

A single generated image returned as a base64 blob. The filename
matches the `filename` field in the index above.

### `picgen://usage`

Per-session token usage report:

```json
{
  "totals": { "inputTokens": 1234, "outputTokens": 5678, "totalTokens": 6912, "requests": 3 },
  "byKey": {
    "openai/gpt-image-1": { "inputTokens": 1234, "outputTokens": 5678, "totalTokens": 6912, "requests": 3 }
  }
}
```

OpenAI `gpt-image-1` reports tokens on every image response. Other
models / providers stay at zero until they expose usage.

The server fires `notifications/resources/list_changed` whenever a new
image is recorded, so connected clients can refresh without polling.

---

## Prompts

Three prompt templates are registered. Each takes structured args and
returns a polished user message ready to feed into `generate_image`
(or to a model directly).

| Name | Args |
| --- | --- |
| `photo_portrait` | `subject`, `mood?`, `lighting?` |
| `product_shot` | `product`, `background?`, `angle?` |
| `logo_design` | `brand`, `concept`, `palette?` |

Example client call:

```jsonc
{
  "name": "photo_portrait",
  "arguments": {
    "subject": "an elderly violin maker in his workshop",
    "mood": "contemplative",
    "lighting": "soft window light from the left"
  }
}
```

returns:

```text
Photorealistic portrait of an elderly violin maker in his workshop,
contemplative mood, soft window light from the left. 85mm lens,
shallow depth of field, sharp focus on eyes, realistic skin texture,
subtle film grain, professional studio quality.
```
