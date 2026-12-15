import { loadConfig, type ActionName } from "./config.js";
import { MockOrderSource } from "./source/mockOrderSource.js";
import type { OrderSource } from "./source/orderSource.js";
import type { OrderAction } from "./actions/action.js";
import { AppendToSheetAction } from "./actions/appendToSheet.js";
import { SendWelcomeEmailAction } from "./actions/sendWelcomeEmail.js";
import { NotifySlackAction } from "./actions/notifySlack.js";
import { IdempotencyStore } from "./lib/idempotency.js";
import { processOrder } from "./pipeline.js";
import { log } from "./lib/logger.js";

function buildActions(enabled: ActionName[], cfg: ReturnType<typeof loadConfig>): OrderAction[] {
  const all: Record<ActionName, () => OrderAction> = {
    sheet: () => new AppendToSheetAction(cfg.source, cfg.outDir),
    email: () => new SendWelcomeEmailAction(cfg.source, cfg.outDir, cfg.emailFrom),
    slack: () => new NotifySlackAction(cfg.slackWebhookUrl),
  };
  return enabled.map((name) => all[name]());
}

export async function run(): Promise<number> {
  const config = loadConfig();
  const actions = buildActions(config.enabledActions, config);

  if (config.source === "shopify") {
    // Real order source (webhook queue / Admin API polling) is the per-store
    // integration step; the pipeline and actions below are unchanged.
    throw new Error("source=shopify: wire up the real OrderSource (see README).");
  }
  const source: OrderSource = new MockOrderSource();

  const orders = await source.fetchNewPaidOrders();
  log.info("order-flow run started", {
    source: config.source,
    orders: orders.length,
    actions: config.enabledActions,
  });

  const store = new IdempotencyStore();
  const results = [];
  for (const order of orders) {
    results.push(await processOrder(order, actions, store));
  }

  const processed = results.length;
  const withFailures = results.filter((r) => r.failed).length;
  const sent = results.filter((r) => r.outcomes.email === "done").length;
  log.info("order-flow run finished", {
    processed,
    welcomeEmailsSent: sent,
    ordersWithFailures: withFailures,
  });

  // Human-readable summary line per order.
  for (const r of results) {
    const parts = Object.entries(r.outcomes)
      .map(([a, o]) => `${a}:${o}`)
      .join(" ");
    process.stdout.write(`${r.order}  ${parts}\n`);
  }

  return withFailures > 0 ? 1 : 0;
}

run()
  .then((code) => process.exit(code))
  .catch((err) => {
    log.error("order-flow crashed", { error: String(err), stack: (err as Error)?.stack });
    process.exit(1);
  });
