import type { Order } from "../domain/types.js";
import type { ActionName } from "../config.js";

/**
 * One side effect to run per order. Actions are independent: the pipeline runs
 * each through retry + idempotency and isolates failures, so a failing email
 * never blocks the sheet append.
 */
export interface OrderAction {
  readonly name: ActionName;
  /** Optional per-order skip (e.g. welcome email only for first-time customers). */
  shouldSkip?(order: Order): boolean;
  run(order: Order): Promise<void>;
}
