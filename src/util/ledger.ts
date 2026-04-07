// In-memory ring buffer of recently saved images.
//
// Lets the resources layer enumerate "what did this server just produce"
// without having to scan PICGEN_OUTPUT_DIR. Bounded so a long-running
// server doesn't grow unboundedly.
//
// When constructed with a `persistPath`, the ledger also reads its prior
// state from disk on boot and writes back (debounced) on every change so
// `find_images` works across server restarts. Writes are atomic via
// temp+rename.

import { basename, dirname } from "node:path";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import type { SavedImage } from "./save.js";

export interface LedgerEntry {
  filename: string;
  path: string;
  mimeType: string;
  bytes: number;
  createdAt: string; // ISO timestamp
  provider: string;
  prompt: string;
}

export type LedgerListener = (entry: LedgerEntry) => void;

export interface LedgerOptions {
  capacity?: number;
  persistPath?: string;
  /** Override for tests — defaults to setTimeout. */
  schedule?: (cb: () => void, ms: number) => unknown;
  /** Override for tests — defaults to clearTimeout. */
  cancel?: (handle: unknown) => void;
}

export class ImageLedger {
  private readonly entries: LedgerEntry[] = [];
  private readonly listeners = new Set<LedgerListener>();
  private readonly capacity: number;
  private readonly persistPath: string | undefined;
  private readonly schedule: (cb: () => void, ms: number) => unknown;
  private readonly cancel: (handle: unknown) => void;
  private flushHandle: unknown = undefined;

  constructor(opts: LedgerOptions | number = {}) {
    // Backwards compat: callers used to pass `new ImageLedger(N)`.
    const o = typeof opts === "number" ? { capacity: opts } : opts;
    this.capacity = o.capacity ?? 100;
    this.persistPath = o.persistPath;
    this.schedule =
      o.schedule ?? ((cb, ms) => setTimeout(cb, ms) as unknown);
    this.cancel = o.cancel ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));

    if (this.persistPath) {
      this.loadFromDisk(this.persistPath);
    }
  }

  record(saved: SavedImage, provider: string, prompt: string): LedgerEntry {
    const entry: LedgerEntry = {
      filename: basename(saved.path),
      path: saved.path,
      mimeType: saved.mimeType,
      bytes: saved.bytes,
      createdAt: new Date().toISOString(),
      provider,
      prompt,
    };
    this.entries.unshift(entry); // newest first
    if (this.entries.length > this.capacity) {
      this.entries.length = this.capacity;
    }
    for (const fn of this.listeners) {
      try {
        fn(entry);
      } catch {
        // Listener failures must not break recording.
      }
    }
    this.scheduleFlush();
    return entry;
  }

  list(): LedgerEntry[] {
    return [...this.entries];
  }

  findByFilename(filename: string): LedgerEntry | undefined {
    return this.entries.find((e) => e.filename === filename);
  }

  size(): number {
    return this.entries.length;
  }

  clear(): void {
    this.entries.length = 0;
    this.scheduleFlush();
  }

  onChange(fn: LedgerListener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Force-write any pending changes immediately. Useful at shutdown. */
  flushNow(): void {
    if (this.flushHandle !== undefined) {
      this.cancel(this.flushHandle);
      this.flushHandle = undefined;
    }
    if (this.persistPath) this.writeToDisk(this.persistPath);
  }

  private scheduleFlush(): void {
    if (!this.persistPath) return;
    if (this.flushHandle !== undefined) this.cancel(this.flushHandle);
    this.flushHandle = this.schedule(() => {
      this.flushHandle = undefined;
      try {
        this.writeToDisk(this.persistPath!);
      } catch {
        // Persist failures are non-fatal — the in-memory ledger keeps working.
      }
    }, 250);
  }

  private writeToDisk(path: string): void {
    mkdirSync(dirname(path), { recursive: true });
    const tmp = `${path}.tmp`;
    writeFileSync(
      tmp,
      JSON.stringify({ version: 1, entries: this.entries }, null, 2),
      "utf8",
    );
    renameSync(tmp, path);
  }

  private loadFromDisk(path: string): void {
    let raw: string;
    try {
      raw = readFileSync(path, "utf8");
    } catch {
      return; // No existing file — fresh start.
    }
    try {
      const parsed = JSON.parse(raw) as { version?: number; entries?: LedgerEntry[] };
      if (Array.isArray(parsed.entries)) {
        for (const e of parsed.entries) this.entries.push(e);
        if (this.entries.length > this.capacity) {
          this.entries.length = this.capacity;
        }
      }
    } catch {
      // Corrupt file — ignore and start fresh.
    }
  }
}
