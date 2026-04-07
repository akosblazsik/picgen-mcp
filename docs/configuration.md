# Configuration

picgen-mcp is configured entirely through environment variables. This
keeps the server stateless from the host's perspective: the same
`dist/index.js` works for Claude Code, Claude Desktop, and the CLI.

## How configuration is loaded

1. `loadConfig()` calls `loadEnvFiles()`, which:
   - Reads `PICGEN_ENV_FILE` if set
   - Walks up from the script directory looking for the project's
     `package.json` (`name: "picgen-mcp"`)
   - Reads `.env.local` then `.env` from the project root
2. `loadConfig()` then reads from `process.env`. **Variables already
   set in the environment always win** — `.env.local` only fills in
   what is missing.

This means you can mix and match: drop API keys in `.env.local` for
local development, then override `PICGEN_OUTPUT_DIR` per-host with an
explicit `env` block.

## Variable reference

### Provider keys

| Variable | Default | Purpose |
| --- | --- | --- |
| `OPENAI_API_KEY` | — | Enables the OpenAI provider |
| `GEMINI_API_KEY` | — | Enables the Gemini/Imagen provider |
| `GOOGLE_API_KEY` | — | Fallback name for Gemini key |
| `MIDJOURNEY_API_KEY` | — | Reserved for the Midjourney stub provider |

A provider is only registered if its key is present. picgen still boots
fine with just one key set — calls to the missing provider return a
clean error.

### Defaults

| Variable | Default | Purpose |
| --- | --- | --- |
| `PICGEN_DEFAULT_PROVIDER` | `openai` | Used when a tool call doesn't specify `provider` |
| `PICGEN_OPENAI_MODEL` | `gpt-image-1` | Default OpenAI model |
| `PICGEN_GEMINI_MODEL` | `imagen-3.0-generate-002` | Default Gemini/Imagen model |
| `PICGEN_OUTPUT_DIR` | `~/Pictures/picgen` | Where saved images land |

### Runtime behavior

| Variable | Default | Purpose |
| --- | --- | --- |
| `PICGEN_MAX_CONCURRENCY` | `4` | Max parallel provider requests across all providers |
| `PICGEN_LOG_LEVEL` | `warn` | One of `silent`, `error`, `warn`, `info`, `debug`. Writes to **stderr** only |
| `PICGEN_LEDGER_FILE` | — | If set, the image ledger is persisted to this JSON file across restarts |
| `PICGEN_ENV_FILE` | — | Force-load this env file in addition to `.env.local` and `.env` |

## Common setups

### Local development (single project, single user)

`.env.local` at the project root, picked up automatically:

```sh
OPENAI_API_KEY=sk-...
GEMINI_API_KEY=...
PICGEN_LEDGER_FILE=./ledger.json
PICGEN_LOG_LEVEL=info
```

### Claude Desktop

Either drop a `.env.local` at the project root (auto-loaded) **or**
add an `env` block to the registered MCP server entry:

```json
"picgen": {
  "command": "node",
  "args": ["/Users/you/Projects/picgen-mcp/dist/index.js"],
  "env": {
    "OPENAI_API_KEY": "sk-...",
    "GEMINI_API_KEY": "...",
    "PICGEN_OUTPUT_DIR": "/Users/you/Pictures/picgen",
    "PICGEN_LEDGER_FILE": "/Users/you/Pictures/picgen/.ledger.json"
  }
}
```

The `env` block takes precedence over `.env.local`.

### CI / scripted use

Pass everything explicitly:

```sh
OPENAI_API_KEY=sk-... \
PICGEN_DEFAULT_PROVIDER=openai \
PICGEN_OPENAI_MODEL=gpt-image-1 \
PICGEN_LOG_LEVEL=debug \
node dist/index.js generate "a clean unit test"
```

## Choosing models

picgen ships with these models pre-declared and known to the
`list_image_models` tool:

| Provider | Models |
| --- | --- |
| OpenAI | `gpt-image-1`, `dall-e-3`, `dall-e-2` |
| Gemini | `imagen-3.0-generate-002`, `imagen-3.0-fast-generate-001` |
| Gemini (describe) | `gemini-2.0-flash` |
| OpenAI (describe) | `gpt-4o-mini` |

A tool call can override the model per request:

```jsonc
// generate_image arguments
{ "prompt": "...", "model": "dall-e-3" }
```

Anything supported by the underlying SDK works — these lists are just
the documented defaults.

## Output directory layout

```
PICGEN_OUTPUT_DIR/
├── openai-20260407-153012-3a4b.png
├── openai-edit-20260407-154322-1f9c.png
├── openai-variation-20260407-160001-22ee.png
├── gemini-20260407-161145-9a08.png
└── .ledger.json            # only if PICGEN_LEDGER_FILE points here
```

Filenames are timestamped (`provider[-prefix]-YYYYMMDD-HHMMSS-rrrr.ext`)
so the directory sorts naturally. Extensions follow the actual mime
type returned by the provider.

## Concurrency and rate limits

`PICGEN_MAX_CONCURRENCY` controls the **shared** semaphore across all
providers. If you set it to 4 and fire 10 generations at once, only 4
will hit the network at a time and the remaining 6 queue in FIFO order.

picgen also retries on 429 / 5xx / network errors with exponential
backoff (3 attempts, 500ms base, jittered). 4xx client errors are never
retried — they would fail the same way every time.

## Logging

picgen writes structured log lines to **stderr** only. stdout is
reserved for JSON-RPC frames in MCP stdio mode, so logging there would
break the protocol.

```text
[picgen debug] openai.generate {"model":"gpt-image-1","n":1}
[picgen warn] openai.generate retry #1 {"err":"429 Too Many Requests"}
[picgen info] openai.generate {"durationMs":2841}
```

Set `PICGEN_LOG_LEVEL=debug` when troubleshooting.
