// Minimal .env file loader.
//
// Reads KEY=VALUE lines from a file and copies them into process.env
// only if the variable is not already set. We deliberately do NOT pull
// in the `dotenv` package — picgen has zero runtime deps outside the
// MCP/OpenAI/Gemini SDKs and the rules we need fit in ~30 lines.
//
// Why this exists: when Claude Desktop launches the server it spawns
// `node dist/index.js` with a minimal environment, so users would have
// to duplicate every API key into the JSON config. Loading a .env.local
// from the project root removes that duplication.

import { readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export interface LoadEnvOptions {
  /** Override the resolved script directory (used by tests). */
  scriptDir?: string;
}

export function parseDotEnv(content: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const rawLine of content.split(/\r?\n/)) {
    let line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    if (line.startsWith("export ")) line = line.slice(7).trimStart();
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    // Strip surrounding quotes if balanced.
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    out[key] = value;
  }
  return out;
}

export function applyEnv(
  parsed: Record<string, string>,
  env: NodeJS.ProcessEnv = process.env,
): string[] {
  const applied: string[] = [];
  for (const [k, v] of Object.entries(parsed)) {
    if (env[k] === undefined || env[k] === "") {
      env[k] = v;
      applied.push(k);
    }
  }
  return applied;
}

function fileExists(path: string): boolean {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

/**
 * Resolve the directory containing this compiled module. When the file
 * lives at `<root>/dist/util/env.js`, the project root is two levels up.
 * Bundled into a single `.mjs` plugin file the parent of the bundle is
 * still the project root, so we just walk one level up too.
 */
function defaultScriptDir(): string {
  try {
    return dirname(fileURLToPath(import.meta.url));
  } catch {
    return process.cwd();
  }
}

/**
 * Walk up from the script directory looking for the project root that
 * contains a `package.json` named "picgen-mcp". Falls back to the script
 * directory itself if no marker is found within 4 levels.
 */
function findProjectRoot(start: string): string {
  let dir = start;
  for (let i = 0; i < 5; i++) {
    const pkg = join(dir, "package.json");
    if (fileExists(pkg)) {
      try {
        const json = JSON.parse(readFileSync(pkg, "utf8")) as { name?: string };
        if (json.name === "picgen-mcp") return dir;
      } catch {
        // ignore parse errors and keep walking
      }
    }
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return start;
}

/**
 * Load `.env.local` then `.env` from the project root, plus any file
 * pointed at by the `PICGEN_ENV_FILE` env var. Existing process.env
 * values always win.
 *
 * Returns the list of files actually loaded — useful for logging.
 */
export function loadEnvFiles(opts: LoadEnvOptions = {}): string[] {
  const candidates: string[] = [];

  if (process.env.PICGEN_ENV_FILE && process.env.PICGEN_ENV_FILE.length > 0) {
    candidates.push(resolve(process.env.PICGEN_ENV_FILE));
  }

  const scriptDir = opts.scriptDir ?? defaultScriptDir();
  const projectRoot = findProjectRoot(scriptDir);
  candidates.push(join(projectRoot, ".env.local"));
  candidates.push(join(projectRoot, ".env"));

  const loaded: string[] = [];
  for (const path of candidates) {
    if (!fileExists(path)) continue;
    try {
      const parsed = parseDotEnv(readFileSync(path, "utf8"));
      applyEnv(parsed);
      loaded.push(path);
    } catch {
      // Non-fatal: a corrupt .env file should never crash the server.
    }
  }
  return loaded;
}
