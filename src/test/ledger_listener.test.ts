// Tests for the new ledger.onChange listener API.

import { test } from "node:test";
import { strict as assert } from "node:assert";
import { ImageLedger, type LedgerEntry } from "../util/ledger.js";

function fakeSaved(name: string) {
  return { path: `/tmp/${name}`, bytes: 1, mimeType: "image/png" };
}

test("ledger.onChange fires for every record", () => {
  const ledger = new ImageLedger();
  const seen: LedgerEntry[] = [];
  ledger.onChange((e) => seen.push(e));

  ledger.record(fakeSaved("a.png"), "openai", "first");
  ledger.record(fakeSaved("b.png"), "gemini", "second");

  assert.equal(seen.length, 2);
  assert.equal(seen[0]?.filename, "a.png");
  assert.equal(seen[1]?.filename, "b.png");
});

test("ledger.onChange disposer removes the listener", () => {
  const ledger = new ImageLedger();
  let count = 0;
  const dispose = ledger.onChange(() => count++);
  ledger.record(fakeSaved("a.png"), "openai", "x");
  dispose();
  ledger.record(fakeSaved("b.png"), "openai", "y");
  assert.equal(count, 1);
});

test("ledger.onChange swallows listener errors", () => {
  const ledger = new ImageLedger();
  ledger.onChange(() => {
    throw new Error("listener exploded");
  });
  // Recording should still succeed and return the entry.
  const entry = ledger.record(fakeSaved("a.png"), "openai", "x");
  assert.equal(entry.filename, "a.png");
  assert.equal(ledger.size(), 1);
});
