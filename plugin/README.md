# picgen — image generation for Claude Code and Claude Desktop

`picgen` bundles the `picgen-mcp` server. It works as a Claude Code
plugin, as a stdio MCP server in Claude Desktop, and as a standalone CLI.
In every host it exposes the same toolkit for generating, editing, and
varying images:

### Tools

- `generate_image` — text-to-image via OpenAI gpt-image-1 / dall-e-3 / dall-e-2
  or Google Imagen. Supports `outputFormat` (png/jpeg/webp) and
  `outputCompression` for OpenAI gpt-image-1.
- `edit_image` — image+prompt editing via OpenAI gpt-image-1 / dall-e-2.
- `generate_image_variation` — produce variations of an existing PNG via
  OpenAI dall-e-2.
- `describe_image` — caption or analyze an image via OpenAI gpt-4o-mini
  or Gemini 2.0 Flash vision.
- `find_images` — search the current session's image ledger by prompt
  substring or provider.
- `open_image` — open an image file in the host OS's default viewer
  (`open` on macOS, `xdg-open` on Linux, `start` on Windows).
- `list_image_models` — see which providers and models are configured.

### Resources

- `picgen://images` — JSON listing of images generated in the current
  session, newest first.
- `picgen://images/{filename}` — fetch a single generated image as a
  base64 blob.
- `picgen://usage` — JSON token-usage report grouped by provider/model.

### Prompts

- `photo_portrait` — photorealistic portrait builder.
- `product_shot` — clean e-commerce product hero shot builder.
- `logo_design` — flat vector logo concept builder.

## Installation

### Claude Code

```sh
make install        # build dist/
make register       # add picgen to ~/.claude.json
```

### Claude Desktop

```sh
make install
make register-desktop   # add picgen to claude_desktop_config.json
```

Then quit and reopen Claude Desktop. The config path is platform-specific:

- macOS — `~/Library/Application Support/Claude/claude_desktop_config.json`
- Linux — `~/.config/Claude/claude_desktop_config.json`
- Windows — `%APPDATA%\Claude\claude_desktop_config.json`

Set `PICGEN_CLAUDE_DESKTOP_CONFIG` to override the path if needed. To
register in both hosts at once: `make register-all`. To remove:
`make unregister-desktop` or `make unregister-all`.

Because Claude Desktop launches the server with a minimal environment,
provide your API keys directly in the registered command. Either edit
the entry that `make register-desktop` writes to add an `env` block, or
export them in the shell that launches Claude Desktop:

```json
{
  "mcpServers": {
    "picgen": {
      "command": "node",
      "args": ["/absolute/path/to/picgen-mcp/dist/index.js"],
      "env": {
        "OPENAI_API_KEY": "sk-...",
        "GEMINI_API_KEY": "..."
      }
    }
  }
}
```

### As a CLI

```sh
picgen-mcp generate "a friendly otter" --provider openai
picgen-mcp describe ./photo.png
picgen-mcp find --query otter
picgen-mcp list
```

## Configuration

Set any of the following environment variables before launching Claude
Code, Claude Desktop, or the CLI. You only need the keys for providers
you intend to use.

| Variable | Purpose |
| --- | --- |
| `OPENAI_API_KEY` | Enables the OpenAI provider |
| `GEMINI_API_KEY` (or `GOOGLE_API_KEY`) | Enables the Gemini/Imagen provider |
| `MIDJOURNEY_API_KEY` | Reserved for the Midjourney provider (Phase 2) |
| `PICGEN_OUTPUT_DIR` | Where images are saved (default: `~/Pictures/picgen`) |
| `PICGEN_DEFAULT_PROVIDER` | `openai` (default), `gemini`, or `midjourney` |
| `PICGEN_OPENAI_MODEL` | Default OpenAI model (default: `gpt-image-1`) |
| `PICGEN_GEMINI_MODEL` | Default Gemini model (default: `imagen-3.0-generate-002`) |
| `PICGEN_LOG_LEVEL` | `silent` \| `error` \| `warn` (default) \| `info` \| `debug` — writes to stderr |
| `PICGEN_MAX_CONCURRENCY` | Max parallel provider requests (default: 4) |
| `PICGEN_LEDGER_FILE` | Optional JSON file to persist the image ledger across restarts |

## Phase status

- **Phase 1** — core generate/edit tools, OpenAI + Gemini/Imagen, Midjourney
  stub.
- **Phase 2** — variation tool, output format options, MCP resources for
  generated images, MCP prompt templates, structured tool error handling,
  injectable test seams. Midjourney still requires a gateway choice.
- **Phase 3** — `describe_image` vision tool, exponential-backoff retries
  on 429/5xx, pre-flight path validation, level-gated stderr logging via
  `PICGEN_LOG_LEVEL`.
- **Phase 4** — `find_images` and `open_image` developer tools,
  per-provider concurrency limiter (`PICGEN_MAX_CONCURRENCY`), live
  resource-list change notifications when new images are recorded, and
  end-to-end MCP protocol tests via `InMemoryTransport`.
- **Phase 5** — persistent ledger via `PICGEN_LEDGER_FILE` (find_images
  works across restarts), token usage tracking with `picgen://usage`
  resource, and a CLI dispatcher with `serve | generate | describe | find
  | list | help` subcommands so picgen-mcp doubles as a one-shot image
  command-line tool.
