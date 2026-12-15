import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import type { OrderSource } from "./orderSource.js";
import type { Order } from "../domain/types.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURES = join(__dirname, "..", "..", "fixtures");

/** Mock order source backed by a JSON fixture of inbound paid orders. */
export class MockOrderSource implements OrderSource {
  async fetchNewPaidOrders(): Promise<Order[]> {
    const orders = JSON.parse(readFileSync(join(FIXTURES, "new-orders.json"), "utf8")) as Order[];
    // Mirror real behaviour: only paid orders enter the automation.
    return orders.filter((o) => o.financialStatus === "paid");
  }
}
