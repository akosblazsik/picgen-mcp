# picgen-mcp

An image-generation MCP server that gives Claude (and any other MCP
client) the ability to generate, edit, vary, and describe images via
**OpenAI** (`gpt-image-1`, `dall-e-3`, `dall-e-2`) and **Google Imagen /
Gemini**. Works in **Claude Code**, **Claude Desktop**, and as a
standalone **CLI**.

```text
"a watercolor fox reading a book by candlelight"
        │
        ▼
   generate_image  ─►  /Users/you/Pictures/picgen/openai-20260407-...png
```

## Highlights

- **Two providers out of the box** — OpenAI and Gemini/Imagen. Each is
  registered lazily based on whether its API key is set, so you can run
  with just one.
- **Seven MCP tools** — generate, edit, variation, describe, find, open,
  list models. All wrapped in clean error envelopes so client failures
  are readable, not stack traces.
- **MCP resources and prompts** — `picgen://images` listing,
  `picgen://images/{filename}` for raw bytes, `picgen://usage` for token
  totals, plus three prompt templates (portrait, product shot, logo).
- **Production polish** — exponential-backoff retries on 429/5xx,
  pre-flight path validation, per-provider concurrency limits,
  persistent ledger across restarts, stderr logging gated by level.
- **Three install paths** — Claude Code, Claude Desktop, and a one-shot
  CLI. The same binary serves all three.

## Quick start

```sh
# 1. Build
make install

# 2. Drop your API keys somewhere (one of):
#    a) ./.env.local in this directory          ← simplest, auto-loaded
#    b) shell env vars                          ← OPENAI_API_KEY=… in your shell
#    c) "env" block in the Claude config        ← see docs/installation.md

# 3. Register with whichever host you use
make register           # Claude Code  (~/.claude.json)
make register-desktop   # Claude Desktop
make register-all       # both

# 4. Try it from the CLI as well
node dist/index.js generate "a friendly otter at sunset"
```

That's it. Restart Claude (⌘Q + reopen) and ask it to generate an image.

## What's in `.env.local`

```sh
OPENAI_API_KEY=sk-...
GEMINI_API_KEY=...
# Optional:
PICGEN_OUTPUT_DIR=/Users/you/Pictures/picgen
PICGEN_LEDGER_FILE=/Users/you/Pictures/picgen/.ledger.json
```

The file is automatically read from the project root at startup.
Variables already set in `process.env` always win, so you can still
override per-host with the JSON config.

## Tools at a glance

| Tool | Purpose | Providers |
| --- | --- | --- |
| `generate_image` | Text → image | OpenAI, Gemini |
| `edit_image` | Image + prompt → edited image | OpenAI |
| `generate_image_variation` | Square PNG → variations | OpenAI (dall-e-2) |
| `describe_image` | Image → caption / analysis | OpenAI, Gemini |
| `find_images` | Search this session's ledger | — |
| `open_image` | Open in system viewer | — |
| `list_image_models` | What's configured | — |

Full reference: [`docs/tools.md`](docs/tools.md).

## Documentation

- [`docs/installation.md`](docs/installation.md) — Claude Code, Claude
  Desktop, CLI, troubleshooting
- [`docs/configuration.md`](docs/configuration.md) — environment
  variables, API keys, providers, output directory
- [`docs/tools.md`](docs/tools.md) — every MCP tool with input schemas
  and example calls
- [`docs/cli.md`](docs/cli.md) — CLI subcommands and flags
- [`docs/architecture.md`](docs/architecture.md) — codebase layout,
  provider abstraction, test seams

## Status

The project is structured as a series of phases (1 through 5). Each
phase ships a coherent slice of functionality and the test suite (87
tests, all unit + integration + end-to-end MCP) stays green. See
[`docs/architecture.md`](docs/architecture.md#phases) for what landed
when.

Midjourney is registered as a provider but its `generate` method throws
a clear "not implemented" error. Wiring it requires picking a third-party
gateway (GoAPI, ImagineAPI, useapi.net, …); the abstraction is in place
when that decision is made.

## Requirements

- Node.js **20** or newer
- An API key from at least one of:
  [OpenAI](https://platform.openai.com/api-keys),
  [Google AI Studio](https://aistudio.google.com/apikey)

## License

MIT
