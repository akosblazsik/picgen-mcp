# CLI reference

picgen-mcp doubles as a one-shot command-line tool. The same binary
that serves MCP clients also dispatches subcommands when you give it
arguments.

```sh
node dist/index.js <subcommand> [args] [--flags]
```

If you've registered the bin via `npm link` (or `npm install -g .`),
you can also use `picgen-mcp <subcommand>`.

## Subcommands

| Subcommand | Purpose |
| --- | --- |
| `serve` (default) | Start the MCP stdio server. This is what Claude Code/Desktop launches. |
| `generate` | One-shot text-to-image |
| `describe` | Caption an existing image |
| `find` | Search the persisted ledger |
| `list` | List configured providers |
| `help` | Show usage and exit |

Running with no arguments is equivalent to `serve`, which keeps the
MCP host integration backwards compatible.

## `generate`

```sh
node dist/index.js generate "<prompt>" [options]
```

Options:

| Flag | Notes |
| --- | --- |
| `--provider <name>` | `openai` \| `gemini` \| `midjourney` |
| `--model <id>` | Override the default model |
| `--n <number>` | Number of images to generate |
| `--size <WxH>` | OpenAI size (e.g. `1024x1024`) |
| `--aspect <ratio>` | Imagen aspect ratio (e.g. `16:9`) |

The command prints the absolute path of every saved image, one per
line. The ledger is also updated and `flushNow()`'d so persisted state
is on disk before the process exits.

```sh
$ node dist/index.js generate "a watercolor fox reading a book"
/Users/you/Pictures/picgen/openai-20260407-153012-3a4b.png
```

## `describe`

```sh
node dist/index.js describe <imagePath> [options]
```

Options:

| Flag | Notes |
| --- | --- |
| `--prompt <text>` | Custom instruction (default: "Describe this image in detail.") |
| `--provider <name>` | `openai` (default) or `gemini` |
| `--model <id>` | Vision model id |

Prints the caption to stdout.

```sh
$ node dist/index.js describe ./photo.jpg --prompt "what mood does this evoke?"
A close-up of a small red fox curled on a wooden desk...
```

## `find`

Query the in-memory or persisted ledger by prompt substring.

```sh
node dist/index.js find [options]
```

Options:

| Flag | Notes |
| --- | --- |
| `--query <text>` | Substring of the original prompt |
| `--provider <name>` | Filter by provider |
| `--limit <n>` | Default 20 |

```sh
$ node dist/index.js find --query fox
[openai] /Users/you/Pictures/picgen/openai-20260407-153012-3a4b.png — a watercolor fox reading a book by candlelight
[gemini] /Users/you/Pictures/picgen/gemini-20260407-160030-9a08.png — a watercolor fox in a forest
```

`find` only returns useful results if the ledger is persisted. Set
`PICGEN_LEDGER_FILE=/path/to/ledger.json` so prior generations show up
across runs.

## `list`

List configured providers and their capabilities.

```sh
$ node dist/index.js list
- openai [generate, edit, variation, describe] default=gpt-image-1
- gemini [generate, describe] default=imagen-3.0-generate-002
```

## `help`

```sh
$ node dist/index.js help
picgen-mcp — image generation MCP server + CLI
...
```

Unknown subcommands print help with an error suffix and exit non-zero.

## Exit codes

| Code | Meaning |
| --- | --- |
| 0 | success |
| 1 | provider failure (network, auth, filtered) |
| 2 | usage error (bad flag, missing positional, unknown command) |

## Composing with shell

```sh
# Save to a known path and open it
node dist/index.js generate "logo for a coffee shop" \
  | xargs -I {} cp {} ./logo.png

# Search and open the most recent matching image
PICGEN_LEDGER_FILE=./ledger.json node dist/index.js find --query coffee --limit 1 \
  | awk -F'— ' '{print $1}' | sed 's/^\[[^]]*\] //' \
  | tr -d ' ' \
  | xargs -I {} open {}
```
