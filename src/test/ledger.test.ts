// Tests for the in-memory image ledger.

import { test } from "node:test";
import { strict as assert } from "node:assert";
import { ImageLedger } from "../util/ledger.js";

function fakeSaved(name: string) {
  return {
    path: `/tmp/picgen/${name}`,
    bytes: name.length,
    mimeType: "image/png",
  };
}

test("ledger records entries newest-first", () => {
  const led = new ImageLedger();
  led.record(fakeSaved("a.png"), "openai", "first");
  led.record(fakeSaved("b.png"), "gemini", "second");

  const list = led.list();
  assert.equal(list.length, 2);
  assert.equal(list[0]?.filename, "b.png"); // newest first
  assert.equal(list[0]?.provider, "gemini");
  assert.equal(list[0]?.prompt, "second");
  assert.equal(list[1]?.filename, "a.png");
});

test("ledger evicts oldest entries past capacity", () => {
  const led = new ImageLedger(3);
  for (let i = 0; i < 5; i++) {
    led.record(fakeSaved(`img-${i}.png`), "openai", `prompt ${i}`);
  }
  assert.equal(led.size(), 3);
  const filenames = led.list().map((e) => e.filename);
  assert.deepEqual(filenames, ["img-4.png", "img-3.png", "img-2.png"]);
});

test("ledger findByFilename returns the right entry", () => {
  const led = new ImageLedger();
  led.record(fakeSaved("kitten.png"), "openai", "a kitten");
  led.record(fakeSaved("puppy.png"), "openai", "a puppy");
  const entry = led.findByFilename("puppy.png");
  assert.ok(entry);
  assert.equal(entry?.prompt, "a puppy");
  assert.equal(led.findByFilename("missing.png"), undefined);
});

test("ledger.clear empties the buffer", () => {
  const led = new ImageLedger();
  led.record(fakeSaved("a.png"), "openai", "x");
  led.clear();
  assert.equal(led.size(), 0);
});
