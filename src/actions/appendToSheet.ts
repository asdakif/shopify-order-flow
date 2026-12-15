import { appendFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { OrderAction } from "./action.js";
import type { Order } from "../domain/types.js";
import type { DataSource } from "../config.js";
import { log } from "../lib/logger.js";

const HEADER = "order,date,customer,email,items,total,currency\n";

function csvRow(order: Order): string {
  const items = order.lines.map((l) => `${l.quantity}x ${l.title}`).join("; ");
  const customer = `${order.customer.firstName} ${order.customer.lastName}`.trim();
  const cells = [
    order.name,
    order.createdAt.slice(0, 10),
    customer,
    order.customer.email,
    items,
    order.totalPrice.toFixed(2),
    order.currencyCode,
  ].map((c) => `"${String(c).replace(/"/g, '""')}"`);
  return cells.join(",") + "\n";
}

/**
 * Append the order as a row to a spreadsheet. In mock mode this writes to a local
 * CSV (out/orders-sheet.csv); against a real store this is where the Google Sheets
 * API `spreadsheets.values.append` call goes — same interface, one file changes.
 */
export class AppendToSheetAction implements OrderAction {
  readonly name = "sheet" as const;

  constructor(
    private readonly source: DataSource,
    private readonly outDir: string,
  ) {}

  async run(order: Order): Promise<void> {
    if (this.source === "shopify") {
      throw new Error(
        "AppendToSheetAction: wire up Google Sheets API (spreadsheets.values.append) — see README.",
      );
    }
    const path = join(this.outDir, "orders-sheet.csv");
    mkdirSync(this.outDir, { recursive: true });
    if (!existsSync(path)) writeFileSync(path, HEADER, "utf8");
    appendFileSync(path, csvRow(order), "utf8");
    log.info("sheet row appended", { order: order.name, path });
  }
}

export { csvRow };
