// Exponential-backoff retry helper for provider network calls.
//
// Retries on "transient" errors: network issues, timeouts, 429 (rate
// limit) and 5xx server errors. Does NOT retry on 4xx client errors
// (bad request, auth) since those will fail the same way on every
// attempt. Sleep time doubles each attempt with a tiny jitter to avoid
// thundering-herd when multiple tools fire at once.

export interface RetryOptions {
  maxAttempts?: number;
  baseDelayMs?: number;
  onRetry?: (attempt: number, err: unknown) => void;
  // Overridable for tests — defaults to `setTimeout`.
  sleep?: (ms: number) => Promise<void>;
}

export function isRetryable(err: unknown): boolean {
  // Network-level failures (from fetch/undici) are always retryable.
  if (err instanceof Error) {
    const name = err.name;
    if (
      name === "AbortError" ||
      name === "FetchError" ||
      name === "ConnectTimeoutError" ||
      name === "SocketError"
    ) {
      return true;
    }
    // Node's global fetch surfaces network errors as TypeError.
    if (name === "TypeError" && /fetch failed|network/i.test(err.message)) {
      return true;
    }
  }
  // OpenAI and @google/genai both attach a `status` code on HTTP errors.
  const status = (err as { status?: number; statusCode?: number }).status
    ?? (err as { status?: number; statusCode?: number }).statusCode;
  if (typeof status === "number") {
    if (status === 408 || status === 409 || status === 429) return true;
    if (status >= 500 && status < 600) return true;
    return false;
  }
  return false;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function retry<T>(
  fn: () => Promise<T>,
  opts: RetryOptions = {},
): Promise<T> {
  const maxAttempts = opts.maxAttempts ?? 3;
  const baseDelay = opts.baseDelayMs ?? 500;
  const sleep = opts.sleep ?? defaultSleep;

  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const canRetry = attempt < maxAttempts && isRetryable(err);
      if (!canRetry) break;
      opts.onRetry?.(attempt, err);
      const jitter = Math.floor(Math.random() * 100);
      await sleep(baseDelay * 2 ** (attempt - 1) + jitter);
    }
  }
  throw lastErr;
}
