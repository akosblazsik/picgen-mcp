// Tests for the concurrency limiter.

import { test } from "node:test";
import { strict as assert } from "node:assert";
import { Limiter } from "../util/limiter.js";

test("limiter caps concurrent in-flight tasks", async () => {
  const limiter = new Limiter(2);
  let peak = 0;
  let active = 0;
  let resolveAll: () => void = () => {};
  const gate = new Promise<void>((r) => (resolveAll = r));

  const tasks = Array.from({ length: 5 }, (_, i) =>
    limiter.run(async () => {
      active++;
      peak = Math.max(peak, active);
      await gate;
      active--;
      return i;
    }),
  );

  // Allow microtasks to settle so the first batch enters the limiter body.
  await new Promise<void>((r) => setImmediate(r));
  assert.equal(limiter.active, 2);
  assert.equal(limiter.queued, 3);

  resolveAll();
  const results = await Promise.all(tasks);
  assert.deepEqual(results, [0, 1, 2, 3, 4]); // FIFO order
  assert.equal(peak, 2);
  assert.equal(limiter.active, 0);
});

test("limiter releases on error so subsequent tasks still run", async () => {
  const limiter = new Limiter(1);
  await assert.rejects(
    limiter.run(async () => {
      throw new Error("boom");
    }),
    /boom/,
  );
  // The next task should not be blocked.
  const result = await limiter.run(async () => 42);
  assert.equal(result, 42);
  assert.equal(limiter.active, 0);
});

test("limiter rejects max < 1", () => {
  assert.throws(() => new Limiter(0), />= 1/);
  assert.throws(() => new Limiter(-3), />= 1/);
});
