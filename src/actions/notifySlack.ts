import type { OrderAction } from "./action.js";
import type { Order } from "../domain/types.js";
import { withRetry } from "../lib/retry.js";
import { log } from "../lib/logger.js";

/**
 * Post a new-order notification to Slack. If no webhook URL is configured (the
 * demo default), it logs the message instead of failing — so the pipeline is
 * fully runnable with zero credentials.
 */
export class NotifySlackAction implements OrderAction {
  readonly name = "slack" as const;

  constructor(
    private readonly webhookUrl: string | undefined,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  private message(order: Order): string {
    const tag = order.customer.ordersCount === 1 ? " 🆕 first-time customer" : "";
    return `🛒 New order ${order.name} — ${order.totalPrice.toFixed(2)} ${order.currencyCode} from ${order.customer.firstName} ${order.customer.lastName}${tag}`;
  }

  async run(order: Order): Promise<void> {
    const text = this.message(order);
    if (!this.webhookUrl) {
      log.info("slack (no webhook configured, logging only)", { order: order.name, text });
      return;
    }
    await withRetry(
      async () => {
        const res = await this.fetchImpl(this.webhookUrl!, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
        });
        if (!res.ok) {
          const err = new Error(`Slack webhook returned ${res.status}`);
          (err as Error & { retryable: boolean }).retryable = res.status === 429 || res.status >= 500;
          throw err;
        }
      },
      { label: "slack webhook", isRetryable: (e) => (e as { retryable?: boolean }).retryable === true },
    );
    log.info("slack notified", { order: order.name });
  }
}
