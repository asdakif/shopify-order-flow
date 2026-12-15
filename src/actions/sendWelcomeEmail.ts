import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { OrderAction } from "./action.js";
import type { Order } from "../domain/types.js";
import type { DataSource } from "../config.js";
import { log } from "../lib/logger.js";

export function renderWelcomeEmail(order: Order, from: string): { subject: string; html: string } {
  const name = order.customer.firstName || "there";
  const items = order.lines
    .map((l) => `<li>${l.quantity} × ${l.title} — ${l.price.toFixed(2)} ${order.currencyCode}</li>`)
    .join("");
  const subject = `Welcome, ${name}! Your order ${order.name} is confirmed 🎉`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${subject}</title></head><body style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;background:#f4f5f7;margin:0;padding:24px;">
  <div style="max-width:520px;margin:0 auto;background:#fff;border-radius:12px;padding:28px;">
    <h1 style="font-size:20px;margin:0 0 8px;">Thanks for your first order, ${name}! 🎉</h1>
    <p style="color:#444;margin:0 0 16px;">We're getting <strong>${order.name}</strong> ready. Here's what you ordered:</p>
    <ul style="color:#444;padding-left:18px;">${items}</ul>
    <p style="font-size:16px;margin:16px 0;"><strong>Total: ${order.totalPrice.toFixed(2)} ${order.currencyCode}</strong></p>
    <p style="color:#444;">As a first-time customer, here's <strong>10% off</strong> your next order: <code style="background:#eef;padding:2px 6px;border-radius:4px;">WELCOME10</code></p>
    <p style="color:#888;font-size:12px;margin-top:24px;">Sent by ${from}</p>
  </div></body></html>`;
  return { subject, html };
}

/**
 * Send a welcome email — only to first-time customers (ordersCount === 1).
 * Returning customers are skipped so they don't get a "welcome" on every order.
 * Mock mode writes the email to out/emails/; a real build swaps in SMTP/SendGrid.
 */
export class SendWelcomeEmailAction implements OrderAction {
  readonly name = "email" as const;

  constructor(
    private readonly source: DataSource,
    private readonly outDir: string,
    private readonly from: string,
  ) {}

  shouldSkip(order: Order): boolean {
    return order.customer.ordersCount !== 1;
  }

  async run(order: Order): Promise<void> {
    const { subject, html } = renderWelcomeEmail(order, this.from);
    if (this.source === "shopify") {
      throw new Error("SendWelcomeEmailAction: wire up your SMTP/transactional provider — see README.");
    }
    const dir = join(this.outDir, "emails");
    mkdirSync(dir, { recursive: true });
    const path = join(dir, `${order.name.replace(/[#]/g, "")}-${order.customer.email}.html`);
    writeFileSync(path, html, "utf8");
    log.info("welcome email rendered", { order: order.name, to: order.customer.email, subject, path });
  }
}
