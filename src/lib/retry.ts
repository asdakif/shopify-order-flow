import { log } from "./logger.js";

export interface RetryOptions {
  retries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  isRetryable?: (err: unknown) => boolean;
  sleep?: (ms: number) => Promise<void>;
  label?: string;
}

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Retry with exponential backoff + full jitter. Survives rate limits and transient failures. */
export async function withRetry<T>(fn: () => Promise<T>, opts: RetryOptions = {}): Promise<T> {
  const retries = opts.retries ?? 4;
  const base = opts.baseDelayMs ?? 300;
  const max = opts.maxDelayMs ?? 8_000;
  const isRetryable = opts.isRetryable ?? (() => true);
  const sleep = opts.sleep ?? defaultSleep;
  const label = opts.label ?? "operation";

  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err) {
      attempt++;
      if (attempt > retries || !isRetryable(err)) {
        log.error("retry exhausted", { label, attempt, error: String(err) });
        throw err;
      }
      const exp = Math.min(max, base * 2 ** (attempt - 1));
      const delay = Math.floor(Math.random() * exp);
      log.warn("retrying after error", { label, attempt, delayMs: delay, error: String(err) });
      await sleep(delay);
    }
  }
}
