import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { processOrder } from "../src/pipeline.js";
import { IdempotencyStore } from "../src/lib/idempotency.js";
import type { OrderAction } from "../src/actions/action.js";
import type { Order } from "../src/domain/types.js";

function makeOrder(ordersCount = 1): Order {
  return {
    id: "o1",
    name: "#2001",
    createdAt: "2026-12-15T08:00:00.000Z",
    currencyCode: "USD",
    totalPrice: 48,
    financialStatus: "paid",
    customer: { id: "c1", email: "a@b.com", firstName: "A", lastName: "B", ordersCount },
    lines: [{ title: "Tee", quantity: 2, price: 24 }],
  };
}

class RecordingAction implements OrderAction {
  calls = 0;
  constructor(
    readonly name: "sheet" | "email" | "slack",
    private readonly behavior: "ok" | "fail" = "ok",
    private readonly skip = false,
  ) {}
  shouldSkip(): boolean {
    return this.skip;
  }
  async run(): Promise<void> {
    this.calls++;
    if (this.behavior === "fail") {
      const e = new Error("boom");
      (e as Error & { retryable: boolean }).retryable = false; // don't waste retries in test
      throw e;
    }
  }
}

let dir: string;
let statePath: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "flow-"));
  statePath = join(dir, "processed.json");
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("processOrder", () => {
  it("runs every applicable action once", async () => {
    const sheet = new RecordingAction("sheet");
    const slack = new RecordingAction("slack");
    const store = new IdempotencyStore(statePath);
    const result = await processOrder(makeOrder(), [sheet, slack], store);
    expect(result.outcomes).toEqual({ sheet: "done", slack: "done" });
    expect(result.failed).toBe(false);
    expect(sheet.calls).toBe(1);
  });

  it("is idempotent across runs — a completed action does not run again", async () => {
    const sheet = new RecordingAction("sheet");
    const order = makeOrder();
    const store1 = new IdempotencyStore(statePath);
    await processOrder(order, [sheet], store1);

    const store2 = new IdempotencyStore(statePath); // fresh process, same state file
    const second = await processOrder(order, [sheet], store2);
    expect(second.outcomes.sheet).toBe("already-done");
    expect(sheet.calls).toBe(1); // not called again
  });

  it("skips an action that opts out (e.g. welcome email for returning customer)", async () => {
    const email = new RecordingAction("email", "ok", true);
    const store = new IdempotencyStore(statePath);
    const result = await processOrder(makeOrder(4), [email], store);
    expect(result.outcomes.email).toBe("skipped");
    expect(email.calls).toBe(0);
  });

  it("isolates a failing action but still runs the others, and retries only the failed one next run", async () => {
    const sheet = new RecordingAction("sheet", "ok");
    const email = new RecordingAction("email", "fail");
    const order = makeOrder();

    const store1 = new IdempotencyStore(statePath);
    const first = await processOrder(order, [sheet, email], store1);
    expect(first.outcomes).toEqual({ sheet: "done", email: "failed" });
    expect(first.failed).toBe(true);

    // Next run: sheet is already-done, only email retries.
    const store2 = new IdempotencyStore(statePath);
    const okEmail = new RecordingAction("email", "ok");
    const second = await processOrder(order, [sheet, okEmail], store2);
    expect(second.outcomes).toEqual({ sheet: "already-done", email: "done" });
    expect(sheet.calls).toBe(1); // never re-ran
    expect(okEmail.calls).toBe(1);
  });
});
