// Usage / token tracker.
//
// OpenAI's gpt-image-1 returns token counts on every image response.
// We accumulate them per provider/model so the user can see what their
// session has cost (in tokens) without having to grep stderr logs.

export interface ProviderUsage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  requests: number;
}

export interface UsageReport {
  totals: ProviderUsage;
  byKey: Record<string, ProviderUsage>;
}

function emptyUsage(): ProviderUsage {
  return { inputTokens: 0, outputTokens: 0, totalTokens: 0, requests: 0 };
}

export class UsageTracker {
  private readonly buckets = new Map<string, ProviderUsage>();

  record(
    provider: string,
    model: string,
    usage: { inputTokens?: number; outputTokens?: number; totalTokens?: number },
  ): void {
    const key = `${provider}/${model}`;
    const bucket = this.buckets.get(key) ?? emptyUsage();
    bucket.inputTokens += usage.inputTokens ?? 0;
    bucket.outputTokens += usage.outputTokens ?? 0;
    bucket.totalTokens +=
      usage.totalTokens ?? (usage.inputTokens ?? 0) + (usage.outputTokens ?? 0);
    bucket.requests += 1;
    this.buckets.set(key, bucket);
  }

  report(): UsageReport {
    const totals = emptyUsage();
    const byKey: Record<string, ProviderUsage> = {};
    for (const [k, v] of this.buckets) {
      byKey[k] = { ...v };
      totals.inputTokens += v.inputTokens;
      totals.outputTokens += v.outputTokens;
      totals.totalTokens += v.totalTokens;
      totals.requests += v.requests;
    }
    return { totals, byKey };
  }

  reset(): void {
    this.buckets.clear();
  }
}
