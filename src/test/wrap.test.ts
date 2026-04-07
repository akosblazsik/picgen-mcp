// Tests for the wrapTool error helper.

import { test } from "node:test";
import { strict as assert } from "node:assert";
import { wrapTool } from "../tools/_wrap.js";

test("wrapTool returns the inner result when no error", async () => {
  const fn = wrapTool<{ value: number }>("noop", async (args) => ({
    content: [{ type: "text", text: `got ${args.value}` }],
  }));
  const result = await fn({ value: 7 });
  assert.equal(result.isError, undefined);
  assert.equal(result.content[0]?.type, "text");
  assert.equal((result.content[0] as { text: string }).text, "got 7");
});

test("wrapTool catches Error and returns isError content", async () => {
  const fn = wrapTool<Record<string, never>>("boom", async () => {
    throw new Error("kaboom");
  });
  const result = await fn({});
  assert.equal(result.isError, true);
  const text = (result.content[0] as { text: string }).text;
  assert.match(text, /^boom failed: kaboom$/);
});

test("wrapTool catches non-Error throws", async () => {
  const fn = wrapTool<Record<string, never>>("strung", async () => {
    throw "literally a string";
  });
  const result = await fn({});
  assert.equal(result.isError, true);
  const text = (result.content[0] as { text: string }).text;
  assert.equal(text, "strung failed: literally a string");
});
