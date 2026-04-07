# Architecture

picgen-mcp is intentionally small. The whole compiled bundle is ~2.3
MB (most of which is the OpenAI and Google SDKs); the picgen code
itself is well under a thousand lines of TypeScript.

## Layout

```
src/
├── index.ts              entry point — picks CLI vs MCP serve mode
├── server.ts             buildServer() — wires tools, resources, prompts
├── config.ts             loadConfig() — env-driven, .env-aware
├── cli.ts                argv parser + subcommand dispatcher
├── providers/
│   ├── types.ts          ImageProvider interface, capability flags
│   ├── index.ts          ProviderRegistry — lazy by API key
│   ├── openai.ts         OpenAI: generate, edit, variation, describe
│   ├── gemini.ts         Gemini/Imagen: generate, describe
│   └── midjourney.ts     stub (architecture in place, no gateway)
├── tools/
│   ├── _wrap.ts          wrapTool() — error envelope helper
│   ├── generate.ts       generate_image
│   ├── edit.ts           edit_image
│   ├── variation.ts      generate_image_variation
│   ├── describe.ts       describe_image
│   ├── find.ts           find_images (also exports matchEntries for tests)
│   ├── open.ts           open_image (cross-platform spawn)
│   └── list_models.ts    list_image_models
├── resources/
│   ├── images.ts         picgen://images and picgen://images/{filename}
│   └── usage.ts          picgen://usage
├── prompts/index.ts      photo_portrait, product_shot, logo_design
├── util/
│   ├── env.ts            .env / .env.local loader
│   ├── save.ts            base64 / URL → disk
│   ├── retry.ts          exponential backoff for 429 / 5xx
│   ├── validate.ts       pre-flight file existence + extension checks
│   ├── log.ts            stderr-only level-gated logger
│   ├── limiter.ts        async semaphore (FIFO)
│   ├── ledger.ts         in-memory + persisted image history
│   └── usage.ts          token usage tracker
└── test/                 87 unit + integration + e2e MCP tests
```

## Layered design

Three layers, each owning one concern:

```
            ┌────────────────────────────────────┐
            │  MCP host (Claude Code, Desktop)   │
            └──────────────────┬─────────────────┘
                               │ JSON-RPC over stdio
                ┌──────────────▼──────────────┐
                │  src/index.ts → buildServer │
                └──────────────┬──────────────┘
                               │
            ┌──────────────────┼──────────────────┐
            ▼                  ▼                  ▼
       tools/             resources/          prompts/
            │                  │                  │
            └──────────────────┼──────────────────┘
                               │
                  ┌────────────▼────────────┐
                  │   ProviderRegistry      │
                  │   (limiter + usage)     │
                  └────────────┬────────────┘
                               │
                  ┌────────────┼────────────┐
                  ▼            ▼            ▼
             openai.ts    gemini.ts    midjourney.ts
```

- **Tools** never touch SDKs directly. They validate inputs, call the
  registry, and shape the response into MCP `CallToolResult` objects.
- **Resources** read from the in-memory ledger / usage tracker only.
- **Providers** are the only place that imports `openai` or
  `@google/genai`. Each one wraps every network call in
  `limiter.run(() => retry(...))` and records usage where available.
- **Util modules** are pure helpers — no provider knowledge.

## Provider abstraction

Every provider implements:

```ts
interface ImageProvider {
  readonly name: ProviderName;
  readonly capabilities: ProviderCapabilities;
  generate(opts: GenerateOptions): Promise<SavedImage[]>;
  edit?(opts: EditOptions): Promise<SavedImage[]>;
  variation?(opts: VariationOptions): Promise<SavedImage[]>;
  describe?(opts: DescribeOptions): Promise<DescribeResult>;
}
```

Methods on `ImageProvider` other than `generate` are optional. Tools
check for them at call time and return a clean error if the selected
provider doesn't support the requested capability:

```ts
if (!provider.edit) {
  throw new Error(`Provider "${provider.name}" does not support image editing.`);
}
```

Adding a new provider (e.g. Stable Diffusion via Replicate) means:

1. Implement the interface in `src/providers/<name>.ts`.
2. Register it conditionally in `src/providers/index.ts` based on the
   relevant API key.
3. Declare its capability flags so `list_image_models` reports correctly.

No tool, resource, or prompt code needs to change.

## Test seams

`buildServer()` accepts an options object so tests can inject a fake
config, registry, and ledger:

```ts
const built = buildServer({
  config: makeConfig({ openaiApiKey: "sk-fake" }),
  registry: new FakeRegistry(new FakeProvider(tmpDir)),
  ledger: new ImageLedger(),
});
```

This is what the end-to-end MCP tests use. They link a real `Client`
to the server via `InMemoryTransport.createLinkedPair()` and exercise
the full JSON-RPC protocol without touching any network.

```
┌──────────────┐  in-memory  ┌──────────────┐
│  MCP Client  │◄──────────► │  buildServer │
└──────────────┘             │   + fake     │
                             │   provider   │
                             └──────────────┘
```

5 of the 87 tests run through this path; the rest are unit tests on
individual modules.

## Phases

The codebase was built in five phases. Each phase is a coherent slice
that ships green tests.

| Phase | Scope |
| --- | --- |
| 1 | Scaffold, OpenAI + Gemini providers, three core tools, MCP stdio entry, plugin scaffolding |
| 2 | `generate_image_variation`, output format options, MCP resources for generated images, MCP prompt templates, structured tool error handling, injectable test seams |
| 3 | `describe_image` vision tool, exponential-backoff retries, pre-flight path validation, level-gated stderr logging |
| 4 | `find_images` and `open_image` developer tools, concurrency limiter, live resource-list change notifications, end-to-end MCP protocol tests via `InMemoryTransport` |
| 5 | Persistent ledger, token usage tracking with `picgen://usage`, CLI dispatcher with `serve / generate / describe / find / list / help` subcommands |
| 5+ | Claude Desktop registration targets, automatic `.env.local` loading |

## Testing

```sh
make test       # full suite (87 tests)
make lint       # tsc --noEmit
```

The tests are split into:

- **Pure unit tests** for each util module (retry, validate, log, save,
  ledger, limiter, usage, env, find matcher, open command builder,
  wrapTool)
- **Provider integration tests** that build a registry against fake
  providers and verify the recording flow
- **End-to-end MCP tests** (`mcp_e2e.test.ts`) that connect a real
  `Client` to a real `buildServer` over `InMemoryTransport` and call
  `listTools`, `listResources`, `listPrompts`, `callTool` (success +
  error envelope path)

Every test runs offline. No real API calls. The test suite finishes in
under 500ms on a laptop.

## Build pipeline

| Target | Output |
| --- | --- |
| `make build` | `dist/` — TypeScript compiled, declaration maps, source maps |
| `make plugin` | `plugin/server/index.mjs` — single-file esbuild bundle for plugin distribution |
| `make plugin-pkg` | `picgen.plugin` — installable zip containing the bundle, `.mcp.json`, `plugin.json`, README, skills |

The plugin bundle is ~2.3 MB. Most of it is the OpenAI and Google
SDKs; picgen's own code is only a few percent of that.
