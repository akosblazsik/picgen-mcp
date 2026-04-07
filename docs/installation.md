# Installation

`picgen-mcp` ships as a single TypeScript MCP server. The same compiled
entry point (`dist/index.js`) serves Claude Code, Claude Desktop, and
the CLI — there is no separate "desktop build" or "CLI build".

## Prerequisites

- **Node.js 20** or newer (`node --version`)
- An API key from at least one provider:
  - OpenAI — <https://platform.openai.com/api-keys>
  - Google AI Studio — <https://aistudio.google.com/apikey>

## 1. Build from source

```sh
git clone <this repo> picgen-mcp
cd picgen-mcp
make install
```

`make install` runs `npm install` and then `tsc`, producing
`dist/index.js`. You can re-run `make build` whenever you change
TypeScript sources, or `make dev` for watch mode.

Verify the build:

```sh
make test       # 87 unit / integration / end-to-end tests
make lint       # tsc --noEmit
```

## 2. Provide API keys

Pick **one** of these — picgen tries them in order.

### Option A: `.env.local` in the project root (recommended for local use)

```sh
cat > .env.local <<'EOF'
OPENAI_API_KEY=sk-...
GEMINI_API_KEY=...
EOF
```

picgen-mcp walks up from its install location looking for the project's
`package.json` (name `picgen-mcp`) and reads `.env.local` then `.env`
from there. Variables already in `process.env` always win, so this is
purely additive.

### Option B: Shell environment variables

```sh
export OPENAI_API_KEY=sk-...
export GEMINI_API_KEY=...
```

This works for terminal-launched tools like the `claude` CLI. **It
does not work for the Claude Desktop app**, because macOS launches GUI
apps from launchd, which doesn't see your shell exports.

### Option C: `env` block in the host's MCP config

Edit the JSON config (see hosts below) and add an `env` field:

```json
"picgen": {
  "command": "node",
  "args": ["/abs/path/to/picgen-mcp/dist/index.js"],
  "env": {
    "OPENAI_API_KEY": "sk-...",
    "GEMINI_API_KEY": "..."
  }
}
```

This is the right path for Claude Desktop on a machine where you don't
want a `.env.local` file.

## 3. Register with a host

### Claude Code

```sh
make register      # writes ~/.claude.json
```

Restart any running `claude` sessions. To remove: `make unregister`.

### Claude Desktop

```sh
make register-desktop
```

This writes to the platform-specific Claude Desktop config:

| OS | Path |
| --- | --- |
| macOS | `~/Library/Application Support/Claude/claude_desktop_config.json` |
| Linux | `~/.config/Claude/claude_desktop_config.json` |
| Windows | `%APPDATA%\Claude\claude_desktop_config.json` |

After registering, **fully quit and reopen Claude Desktop** (⌘Q on
macOS — closing the window is not enough). To remove:
`make unregister-desktop`.

To override the config path (for tests or unusual installs), set
`PICGEN_CLAUDE_DESKTOP_CONFIG`:

```sh
PICGEN_CLAUDE_DESKTOP_CONFIG=/tmp/test.json make register-desktop
```

### Both at once

```sh
make register-all     # Claude Code + Claude Desktop
make unregister-all   # remove from both
```

### As a Claude Code plugin

```sh
make plugin           # builds plugin/server/index.mjs
make plugin-pkg       # produces picgen.plugin (zip file)
```

The packaged `picgen.plugin` can be installed via Claude Code's plugin
system. Note that a packaged plugin lives outside the project directory,
so it cannot read `.env.local` — provide keys via the `env` block in
the plugin's `.mcp.json` instead.

## 4. Verify

From a stripped environment (the same way Claude Desktop launches it):

```sh
env -i HOME="$HOME" PATH="$PATH" node dist/index.js list
```

You should see one or both providers listed:

```text
- openai [generate, edit, variation, describe] default=gpt-image-1
- gemini [generate, describe] default=imagen-3.0-generate-002
```

If neither provider appears, picgen could not find an API key — see
[Troubleshooting](#troubleshooting).

Try a real generation from the CLI:

```sh
node dist/index.js generate "a watercolor fox reading a book by candlelight"
```

The absolute path of the saved image is printed to stdout.

## Troubleshooting

### "No image providers configured"

picgen could not find any API keys. Check, in order:

1. Is there a `.env.local` (or `.env`) at the project root with
   `OPENAI_API_KEY` or `GEMINI_API_KEY`?
2. Is the project root the directory containing `package.json` with
   `name: "picgen-mcp"`? Run `cat package.json | head -3` to confirm.
3. If you registered with an `env` block in the host config, do the
   keys actually have values (not empty strings)?
4. As a last resort, set `PICGEN_LOG_LEVEL=debug` and watch stderr —
   picgen logs which env files it loaded.

### Claude Desktop doesn't see picgen at all

- Did you fully quit Claude Desktop with ⌘Q (not just close the window)?
- Is the entry actually in `claude_desktop_config.json`? Run
  `cat "$HOME/Library/Application Support/Claude/claude_desktop_config.json"`.
- Does the `args` path point to a real `dist/index.js`? Re-run
  `make register-desktop` after building.

### Tool calls return "file not found"

Tools like `edit_image`, `describe_image`, `open_image`, and
`generate_image_variation` validate input paths before calling the
provider. Provide an **absolute path**, not a relative one — Claude
Desktop's working directory is rarely what you expect.

### OpenAI returns 429

picgen retries 429s up to three times with exponential backoff. If
they keep failing, you're hitting your account's hard rate limit. Lower
`PICGEN_MAX_CONCURRENCY` (default 4) and retry.

### Gemini filters the image

Imagen surfaces "responsible AI" filter reasons through `raiFilteredReason`.
picgen turns those into a clean error message. Adjust the prompt to
avoid filter triggers (people, faces in some regions, etc.).
