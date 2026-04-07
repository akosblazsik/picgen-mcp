// Tests for the retry helper.

import { test } from "node:test";
import { strict as assert } from "node:assert";
import { retry, isRetryable } from "../util/retry.js";

test("retry returns immediately on success", async () => {
  let calls = 0;
  const result = await retry(async () => {
    calls++;
    return "ok";
  });
  assert.equal(result, "ok");
  assert.equal(calls, 1);
});

test("retry retries transient errors and eventually succeeds", async () => {
  let calls = 0;
  const result = await retry(
    async () => {
      calls++;
      if (calls < 3) {
        const err = new Error("rate limited") as Error & { status?: number };
        err.status = 429;
        throw err;
      }
      return "done";
    },
    { maxAttempts: 5, baseDelayMs: 1, sleep: async () => {} },
  );
  assert.equal(result, "done");
  assert.equal(calls, 3);
});

test("retry gives up after maxAttempts", async () => {
  let calls = 0;
  await assert.rejects(
    retry(
      async () => {
        calls++;
        const err = new Error("server error") as Error & { status?: number };
        err.status = 503;
        throw err;
      },
      { maxAttempts: 3, baseDelayMs: 1, sleep: async () => {} },
    ),
    /server error/,
  );
  assert.equal(calls, 3);
});

test("retry does not retry 4xx client errors", async () => {
  let calls = 0;
  await assert.rejects(
    retry(
      async () => {
        calls++;
        const err = new Error("bad request") as Error & { status?: number };
        err.status = 400;
        throw err;
      },
      { maxAttempts: 5, baseDelayMs: 1, sleep: async () => {} },
    ),
    /bad request/,
  );
  assert.equal(calls, 1); // no retry
});

test("retry invokes onRetry callback with attempt and error", async () => {
  const calls: Array<{ attempt: number; msg: string }> = [];
  await assert.rejects(
    retry(
      async () => {
        const err = new Error("boom") as Error & { status?: number };
        err.status = 500;
        throw err;
      },
      {
        maxAttempts: 3,
        baseDelayMs: 1,
        sleep: async () => {},
        onRetry: (attempt, err) => {
          calls.push({ attempt, msg: (err as Error).message });
        },
      },
    ),
  );
  assert.equal(calls.length, 2); // two retries before final failure
  assert.equal(calls[0]?.attempt, 1);
  assert.equal(calls[1]?.attempt, 2);
});

test("isRetryable classifies error shapes correctly", () => {
  assert.equal(isRetryable({ status: 429 }), true);
  assert.equal(isRetryable({ status: 500 }), true);
  assert.equal(isRetryable({ status: 502 }), true);
  assert.equal(isRetryable({ status: 400 }), false);
  assert.equal(isRetryable({ status: 401 }), false);
  assert.equal(isRetryable({ status: 404 }), false);
  assert.equal(isRetryable(new Error("whatever")), false);

  const abortErr = new Error("aborted");
  abortErr.name = "AbortError";
  assert.equal(isRetryable(abortErr), true);
});
