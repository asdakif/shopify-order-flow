import type { Order } from "./domain/types.js";
import type { OrderAction } from "./actions/action.js";
import type { IdempotencyStore } from "./lib/idempotency.js";
import { withRetry } from "./lib/retry.js";
import { log } from "./lib/logger.js";

export type ActionOutcome = "done" | "skipped" | "already-done" | "failed";

export interface OrderResult {
  order: string;
  outcomes: Record<string, ActionOutcome>;
  failed: boolean;
}

function key(order: Order, action: OrderAction): string {
  return `${order.id}:${action.name}`;
}

/**
 * Process a single order through every action. Each (order, action) pair is:
 *  - skipped if the action opts out for this order (and recorded, so it won't retry),
 *  - skipped if already completed on a previous run (idempotency),
 *  - otherwise executed with retry; a failure is isolated and left un-recorded so
 *    only that action retries next run — the others still run.
 */
export async function processOrder(
  order: Order,
  actions: OrderAction[],
  store: IdempotencyStore,
): Promise<OrderResult> {
  const outcomes: Record<string, ActionOutcome> = {};
  let failed = false;

  for (const action of actions) {
    const k = key(order, action);

    if (action.shouldSkip?.(order)) {
      store.markDone(k); // decided not-applicable → never reconsider
      outcomes[action.name] = "skipped";
      continue;
    }
    if (store.isDone(k)) {
      outcomes[action.name] = "already-done";
      continue;
    }

    try {
      await withRetry(() => action.run(order), {
        label: `${action.name} ${order.name}`,
        isRetryable: (e) => (e as { retryable?: boolean }).retryable !== false,
      });
      store.markDone(k);
      outcomes[action.name] = "done";
    } catch (err) {
      failed = true;
      outcomes[action.name] = "failed";
      log.error("action failed (isolated, will retry next run)", {
        order: order.name,
        action: action.name,
        error: String(err),
      });
    }
  }

  return { order: order.name, outcomes, failed };
}
