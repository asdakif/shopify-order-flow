import { describe, it, expect } from "vitest";
import { renderWelcomeEmail, SendWelcomeEmailAction } from "../src/actions/sendWelcomeEmail.js";
import { csvRow } from "../src/actions/appendToSheet.js";
import { NotifySlackAction } from "../src/actions/notifySlack.js";
import type { Order } from "../src/domain/types.js";

function order(ordersCount = 1): Order {
  return {
    id: "o1", name: "#2001", createdAt: "2026-12-15T08:00:00.000Z", currencyCode: "USD",
    totalPrice: 48, financialStatus: "paid",
    customer: { id: "c1", email: "ayse@example.com", firstName: "Ayşe", lastName: "Demir", ordersCount },
    lines: [{ title: "Classic Tee — M", quantity: 2, price: 24 }],
  };
}

describe("welcome email", () => {
  it("renders subject + body with customer name and items", () => {
    const { subject, html } = renderWelcomeEmail(order(), "Demo <x@y.z>");
    expect(subject).toContain("Ayşe");
    expect(subject).toContain("#2001");
    expect(html).toContain("Classic Tee — M");
    expect(html).toContain("WELCOME10");
  });

  it("only applies to first-time customers", () => {
    const action = new SendWelcomeEmailAction("mock", "out", "Demo <x@y.z>");
    expect(action.shouldSkip(order(1))).toBe(false);
    expect(action.shouldSkip(order(2))).toBe(true);
  });
});

describe("sheet row", () => {
  it("produces a CSV-escaped row with order fields", () => {
    const row = csvRow(order());
    expect(row).toContain("#2001");
    expect(row).toContain("ayse@example.com");
    expect(row).toContain("2x Classic Tee");
    expect(row).toContain("48.00");
  });
});

describe("slack action", () => {
  it("posts and flags first-time customers", async () => {
    const calls: { url: string; body: string }[] = [];
    const fakeFetch = (async (url: string, init: RequestInit) => {
      calls.push({ url, body: String(init.body) });
      return { ok: true, status: 200 } as Response;
    }) as unknown as typeof fetch;

    const action = new NotifySlackAction("https://hooks.slack.test/abc", fakeFetch);
    await action.run(order(1));
    expect(calls).toHaveLength(1);
    expect(calls[0]?.body).toContain("first-time customer");
    expect(calls[0]?.body).toContain("#2001");
  });

  it("logs instead of failing when no webhook is configured", async () => {
    const action = new NotifySlackAction(undefined);
    await expect(action.run(order())).resolves.toBeUndefined();
  });
});
