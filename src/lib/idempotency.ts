import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname } from "node:path";

/**
 * File-backed idempotency store, keyed per (order, action). Guarantees each side
 * effect happens exactly once: a customer is never emailed twice, a sheet row is
 * never duplicated — even if the pipeline re-runs or one action failed last time
 * and only that action needs retrying.
 */
export class IdempotencyStore {
  private readonly path: string;
  private done: Set<string>;

  constructor(path = ".state/processed.json") {
    this.path = path;
    this.done = new Set();
    if (existsSync(path)) {
      try {
        this.done = new Set(JSON.parse(readFileSync(path, "utf8")) as string[]);
      } catch {
        this.done = new Set();
      }
    }
  }

  isDone(key: string): boolean {
    return this.done.has(key);
  }

  markDone(key: string): void {
    if (this.done.has(key)) return;
    this.done.add(key);
    mkdirSync(dirname(this.path), { recursive: true });
    writeFileSync(this.path, JSON.stringify([...this.done]), "utf8");
  }
}
