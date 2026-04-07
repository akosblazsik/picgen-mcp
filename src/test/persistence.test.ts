// Tests for ledger persistence (load on boot, save on change).

import { test } from "node:test";
import { strict as assert } from "node:assert";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ImageLedger } from "../util/ledger.js";

function fakeSaved(name: string) {
  return { path: `/tmp/${name}`, bytes: 1, mimeType: "image/png" };
}

test("ledger persists on flushNow and reloads on next boot", async () => {
  const dir = await mkdtemp(join(tmpdir(), "picgen-persist-"));
  try {
    const file = join(dir, "ledger.json");
    const led1 = new ImageLedger({ persistPath: file });
    led1.record(fakeSaved("a.png"), "openai", "first");
    led1.record(fakeSaved("b.png"), "gemini", "second");
    led1.flushNow();
    assert.ok(existsSync(file));

    const raw = JSON.parse(await readFile(file, "utf8"));
    assert.equal(raw.version, 1);
    assert.equal(raw.entries.length, 2);

    const led2 = new ImageLedger({ persistPath: file });
    assert.equal(led2.size(), 2);
    // Order should be preserved (newest first as recorded).
    assert.equal(led2.list()[0]?.filename, "b.png");
    assert.equal(led2.list()[1]?.filename, "a.png");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("ledger flush is debounced and triggered by schedule callback", () => {
  const writes: string[] = [];
  let scheduledCb: (() => void) | undefined;

  // Stub schedule/cancel so we can drive flushes deterministically.
  const schedule = (cb: () => void, _ms: number) => {
    scheduledCb = cb;
    return { id: 1 };
  };
  const cancel = () => {
    scheduledCb = undefined;
  };

  const led = new ImageLedger({
    persistPath: "/tmp/won't-actually-write.json",
    schedule,
    cancel,
  });

  led.record(fakeSaved("a.png"), "openai", "1");
  led.record(fakeSaved("b.png"), "openai", "2");
  led.record(fakeSaved("c.png"), "openai", "3");

  // Three records but only one schedule should be pending (latest reset).
  assert.ok(scheduledCb, "expected a scheduled flush callback");
  // Override the write side-effect so we don't touch /tmp.
  (led as unknown as { writeToDisk: (p: string) => void }).writeToDisk = (p) =>
    writes.push(p);
  scheduledCb!();
  assert.deepEqual(writes, ["/tmp/won't-actually-write.json"]);
});

test("ledger ignores corrupt persisted file gracefully", async () => {
  const dir = await mkdtemp(join(tmpdir(), "picgen-persist-"));
  try {
    const file = join(dir, "ledger.json");
    await (await import("node:fs/promises")).writeFile(file, "{not valid json");
    const led = new ImageLedger({ persistPath: file });
    assert.equal(led.size(), 0);
    // Should still record fine.
    led.record(fakeSaved("recovery.png"), "openai", "ok");
    assert.equal(led.size(), 1);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("ledger with no persistPath is a no-op for disk", () => {
  const led = new ImageLedger();
  led.record(fakeSaved("a.png"), "openai", "x");
  led.flushNow(); // should not throw
  assert.equal(led.size(), 1);
});
