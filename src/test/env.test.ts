// Tests for the .env file loader.

import { test } from "node:test";
import { strict as assert } from "node:assert";
import { mkdtemp, rm, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { applyEnv, loadEnvFiles, parseDotEnv } from "../util/env.js";

test("parseDotEnv handles basic KEY=VALUE lines", () => {
  const out = parseDotEnv(`
    OPENAI_API_KEY=sk-test
    GEMINI_API_KEY=g-test
  `);
  assert.equal(out.OPENAI_API_KEY, "sk-test");
  assert.equal(out.GEMINI_API_KEY, "g-test");
});

test("parseDotEnv strips matching quotes", () => {
  const out = parseDotEnv(`
    A="double quoted"
    B='single quoted'
    C=plain
    D="mismatched'
  `);
  assert.equal(out.A, "double quoted");
  assert.equal(out.B, "single quoted");
  assert.equal(out.C, "plain");
  // Mismatched quotes are left intact.
  assert.equal(out.D, `"mismatched'`);
});

test("parseDotEnv skips comments and blank lines", () => {
  const out = parseDotEnv(`
# this is a comment
    # indented comment
A=1

B=2
  `);
  assert.deepEqual(out, { A: "1", B: "2" });
});

test("parseDotEnv strips leading 'export '", () => {
  const out = parseDotEnv(`export FOO=bar\n  export BAZ=qux`);
  assert.equal(out.FOO, "bar");
  assert.equal(out.BAZ, "qux");
});

test("applyEnv only sets variables that are unset or empty", () => {
  const env: NodeJS.ProcessEnv = { EXISTING: "keep", EMPTY: "" };
  const applied = applyEnv({ EXISTING: "overwrite", EMPTY: "filled", NEW: "added" }, env);
  assert.equal(env.EXISTING, "keep");
  assert.equal(env.EMPTY, "filled");
  assert.equal(env.NEW, "added");
  assert.deepEqual(applied.sort(), ["EMPTY", "NEW"]);
});

test("loadEnvFiles reads .env.local from a project marker", async () => {
  const dir = await mkdtemp(join(tmpdir(), "picgen-env-"));
  try {
    // Create a fake project root with package.json + .env.local + nested dist
    await writeFile(
      join(dir, "package.json"),
      JSON.stringify({ name: "picgen-mcp" }),
    );
    await writeFile(join(dir, ".env.local"), "PICGEN_TEST_FOUND=yes\n");
    const distUtil = join(dir, "dist", "util");
    await mkdir(distUtil, { recursive: true });

    // Snapshot the env so we can restore it after the test.
    const prev = process.env.PICGEN_TEST_FOUND;
    delete process.env.PICGEN_TEST_FOUND;

    const loaded = loadEnvFiles({ scriptDir: distUtil });
    try {
      assert.ok(loaded.some((p) => p.endsWith(".env.local")));
      assert.equal(process.env.PICGEN_TEST_FOUND, "yes");
    } finally {
      if (prev === undefined) delete process.env.PICGEN_TEST_FOUND;
      else process.env.PICGEN_TEST_FOUND = prev;
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("loadEnvFiles never overwrites existing process.env", async () => {
  const dir = await mkdtemp(join(tmpdir(), "picgen-env-"));
  try {
    await writeFile(
      join(dir, "package.json"),
      JSON.stringify({ name: "picgen-mcp" }),
    );
    await writeFile(join(dir, ".env.local"), "PICGEN_TEST_KEEP=from-file\n");

    process.env.PICGEN_TEST_KEEP = "already-set";
    try {
      loadEnvFiles({ scriptDir: dir });
      assert.equal(process.env.PICGEN_TEST_KEEP, "already-set");
    } finally {
      delete process.env.PICGEN_TEST_KEEP;
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("loadEnvFiles with no env files loads nothing and does not throw", async () => {
  const dir = await mkdtemp(join(tmpdir(), "picgen-env-"));
  try {
    const loaded = loadEnvFiles({ scriptDir: dir });
    assert.equal(loaded.length, 0);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
