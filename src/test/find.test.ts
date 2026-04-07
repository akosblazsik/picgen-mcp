// Tests for the find_images matching helper.

import { test } from "node:test";
import { strict as assert } from "node:assert";
import { matchEntries } from "../tools/find.js";
import type { LedgerEntry } from "../util/ledger.js";

function entry(overrides: Partial<LedgerEntry>): LedgerEntry {
  return {
    filename: "x.png",
    path: "/tmp/x.png",
    mimeType: "image/png",
    bytes: 1,
    createdAt: new Date().toISOString(),
    provider: "openai",
    prompt: "default prompt",
    ...overrides,
  };
}

test("matchEntries returns everything when no filters", () => {
  const entries = [
    entry({ filename: "a.png", prompt: "alpha" }),
    entry({ filename: "b.png", prompt: "beta" }),
  ];
  const matches = matchEntries(entries, undefined, undefined, 10);
  assert.equal(matches.length, 2);
});

test("matchEntries filters by case-insensitive prompt substring", () => {
  const entries = [
    entry({ filename: "1.png", prompt: "A red velvet cake" }),
    entry({ filename: "2.png", prompt: "a blue ocean" }),
    entry({ filename: "3.png", prompt: "Pink CAKE design" }),
  ];
  const matches = matchEntries(entries, "cake", undefined, 10);
  assert.equal(matches.length, 2);
  assert.deepEqual(
    matches.map((e) => e.filename),
    ["1.png", "3.png"],
  );
});

test("matchEntries filters by provider", () => {
  const entries = [
    entry({ filename: "1.png", provider: "openai" }),
    entry({ filename: "2.png", provider: "gemini" }),
    entry({ filename: "3.png", provider: "openai" }),
  ];
  const matches = matchEntries(entries, undefined, "gemini", 10);
  assert.equal(matches.length, 1);
  assert.equal(matches[0]?.filename, "2.png");
});

test("matchEntries respects limit", () => {
  const entries = Array.from({ length: 10 }, (_, i) =>
    entry({ filename: `${i}.png`, prompt: "shared" }),
  );
  const matches = matchEntries(entries, "shared", undefined, 3);
  assert.equal(matches.length, 3);
});

test("matchEntries combines filters", () => {
  const entries = [
    entry({ filename: "1.png", provider: "openai", prompt: "happy dog" }),
    entry({ filename: "2.png", provider: "gemini", prompt: "happy dog" }),
    entry({ filename: "3.png", provider: "openai", prompt: "sad cat" }),
  ];
  const matches = matchEntries(entries, "dog", "openai", 10);
  assert.equal(matches.length, 1);
  assert.equal(matches[0]?.filename, "1.png");
});
