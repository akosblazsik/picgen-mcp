// Tiny async semaphore that bounds the number of concurrent operations.
//
// Used to wrap provider calls so we never fire more than N requests at
// once against the same backend. Pure FIFO order — work items are run
// in the order .run() was called.

export class Limiter {
  private inFlight = 0;
  private readonly waiting: Array<() => void> = [];

  constructor(private readonly max: number) {
    if (max < 1) throw new Error("Limiter max must be >= 1");
  }

  async run<T>(fn: () => Promise<T>): Promise<T> {
    await this.acquire();
    try {
      return await fn();
    } finally {
      this.release();
    }
  }

  /** Number of currently in-flight tasks. Exposed for tests. */
  get active(): number {
    return this.inFlight;
  }

  /** Number of tasks waiting for a slot. Exposed for tests. */
  get queued(): number {
    return this.waiting.length;
  }

  private acquire(): Promise<void> {
    if (this.inFlight < this.max) {
      this.inFlight++;
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this.waiting.push(() => {
        this.inFlight++;
        resolve();
      });
    });
  }

  private release(): void {
    this.inFlight--;
    const next = this.waiting.shift();
    if (next) next();
  }
}
