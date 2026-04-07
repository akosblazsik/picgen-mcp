// Tests for the usage tracker.

import { test } from "node:test";
import { strict as assert } from "node:assert";
import { UsageTracker } from "../util/usage.js";

test("UsageTracker accumulates per (provider, model)", () => {
  const tracker = new UsageTracker();
  tracker.record("openai", "gpt-image-1", { inputTokens: 10, outputTokens: 20, totalTokens: 30 });
  tracker.record("openai", "gpt-image-1", { inputTokens: 5, outputTokens: 7, totalTokens: 12 });
  tracker.record("openai", "dall-e-3", { inputTokens: 100, outputTokens: 0, totalTokens: 100 });

  const report = tracker.report();
  assert.equal(report.byKey["openai/gpt-image-1"]?.inputTokens, 15);
  assert.equal(report.byKey["openai/gpt-image-1"]?.outputTokens, 27);
  assert.equal(report.byKey["openai/gpt-image-1"]?.totalTokens, 42);
  assert.equal(report.byKey["openai/gpt-image-1"]?.requests, 2);

  assert.equal(report.byKey["openai/dall-e-3"]?.requests, 1);

  assert.equal(report.totals.inputTokens, 115);
  assert.equal(report.totals.totalTokens, 142);
  assert.equal(report.totals.requests, 3);
});

test("UsageTracker computes total when not provided", () => {
  const tracker = new UsageTracker();
  tracker.record("openai", "gpt-image-1", { inputTokens: 3, outputTokens: 4 });
  const report = tracker.report();
  assert.equal(report.byKey["openai/gpt-image-1"]?.totalTokens, 7);
});

test("UsageTracker reset empties everything", () => {
  const tracker = new UsageTracker();
  tracker.record("openai", "gpt-image-1", { inputTokens: 1, outputTokens: 2 });
  tracker.reset();
  const report = tracker.report();
  assert.equal(report.totals.requests, 0);
  assert.deepEqual(report.byKey, {});
});
