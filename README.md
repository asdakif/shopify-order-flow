# Shopify Order Flow

Event-driven Shopify order automation: the moment a **new paid order** comes in, it

1. **appends the order to a Google Sheet** (live order log for ops/finance),
2. **sends a branded welcome email** — but only to **first-time customers**, and
3. **notifies Slack** with the order (first-time buyers flagged).

Built to run unattended: **idempotent per (order, action)**, **retrying**, and **fail-soft** — so a customer is never emailed twice, a sheet row is never duplicated, and one failing step never blocks the others.

> **The problem it kills:** store owners wire this up with a chain of brittle zaps that double-send emails on retries, duplicate rows, and silently drop steps when an API hiccups. This does it once, correctly, every time.

---

## What happens per order

| Action | Behaviour |
| --- | --- |
| **Append to Sheet** | One CSV/Sheets row per order — order #, date, customer, email, items, total |
| **Welcome email** | Rendered branded HTML with a `WELCOME10` code — **skipped for returning customers** |
| **Slack notify** | `🛒 New order #2001 — $48.00 from Ayşe Demir 🆕 first-time customer` |

### Sample run

```
#2001  sheet:done  email:done     slack:done      ← first-time customer → emailed
#2002  sheet:done  email:skipped  slack:done      ← 4th order → no welcome email
#2004  sheet:done  email:done     slack:done

welcomeEmailsSent: 2 · ordersWithFailures: 0
```

Run it a second time and every action reports `already-done` — **zero duplicate rows, zero duplicate emails.**

Sample artifacts: [`out/sample-orders-sheet.csv`](out/sample-orders-sheet.csv) · [`out/sample-welcome-email.html`](out/sample-welcome-email.html)

---

## Run it (zero setup)

Runs against realistic mock orders — no Shopify/Google/SMTP credentials needed:

```bash
npm install
npm run demo     # processes the orders, writes out/orders-sheet.csv + out/emails/*.html
npm test         # 9 tests: idempotency, fail-soft isolation, first-time-only email
```

## Connect real services

Each integration lives behind one interface, so going live only touches adapter files:

- **Orders** — implement `OrderSource` (Shopify webhook queue or Admin API polling).
- **Sheet** — swap the mock CSV write in `src/actions/appendToSheet.ts` for `spreadsheets.values.append`.
- **Email** — swap the mock file write in `src/actions/sendWelcomeEmail.ts` for SMTP/SendGrid/Resend.

```bash
cp .env.example .env   # fill in Shopify / Google / SMTP / Slack
npm start -- --source=shopify --actions=sheet,email,slack
```

Run it from a Shopify `orders/paid` webhook, or on a cron that polls for new orders — the idempotency store makes re-delivery safe either way.

---

## Why this isn't a brittle zap

- **Idempotent per (order, action)** (`src/lib/idempotency.ts`) — exactly-once side effects, even on retries or webhook re-delivery.
- **Fail-soft isolation** (`src/pipeline.ts`) — a down email provider doesn't stop the sheet append; only the failed action retries next run.
- **Retry + backoff** (`src/lib/retry.ts`) — survives 429/5xx from Shopify, Google, Slack.
- **First-time-only logic** — returning customers don't get a "welcome" on every order.
- **Swappable adapters** — business logic tested against interfaces, not live APIs.
- **Structured JSONL logging** — every action's outcome is greppable.

## Architecture

```
OrderSource (mock | Shopify) → new paid orders
        │
   for each order → pipeline
        │
   ┌────┴─────┬───────────┐
 Sheet      Email       Slack        ← each: skip? → idempotent? → run w/ retry
   └────┬─────┴───────────┘
   per-(order,action) idempotency · failures isolated
```

## Stack

TypeScript · Node 20 · Vitest · zero runtime dependencies (native `fetch`).

---

## More e-commerce automation demos

- **[shopify-daily-ops-bot](https://github.com/asdakif/shopify-daily-ops-bot)** — automated daily sales / low-stock / refund report to Slack + HTML, with retries and idempotency.
- **[shopify-supplier-sync](https://github.com/asdakif/shopify-supplier-sync)** — safe price/stock sync from a supplier feed with a change-ratio guard and dry-run diff.
- More on my GitHub: **[github.com/asdakif](https://github.com/asdakif)**

---

*Built by Akif — automation & backend integration for e-commerce. Want this wired to your store? Let's talk.*
