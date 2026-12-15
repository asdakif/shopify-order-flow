/** Central, validated config. CLI flags > env vars > safe defaults. */

export type DataSource = "mock" | "shopify";
export type ActionName = "sheet" | "email" | "slack";

export interface Config {
  source: DataSource;
  enabledActions: ActionName[];
  emailFrom: string;
  outDir: string;
  slackWebhookUrl: string | undefined;
}

function parseFlags(argv: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const arg of argv) {
    const m = /^--([^=]+)=(.*)$/.exec(arg);
    if (m && m[1] !== undefined && m[2] !== undefined) out[m[1]] = m[2];
  }
  return out;
}

export function loadConfig(argv: string[] = process.argv.slice(2)): Config {
  const flags = parseFlags(argv);

  const source = (flags.source ?? process.env.DATA_SOURCE ?? "mock") as DataSource;
  if (source !== "mock" && source !== "shopify") {
    throw new Error(`Invalid --source "${source}". Use "mock" or "shopify".`);
  }

  const raw = flags.actions ?? process.env.ENABLED_ACTIONS ?? "sheet,email,slack";
  const enabledActions = raw
    .split(",")
    .map((a) => a.trim())
    .filter((a): a is ActionName => a === "sheet" || a === "email" || a === "slack");

  const config: Config = {
    source,
    enabledActions,
    emailFrom: process.env.EMAIL_FROM ?? "Demo Store <hello@demo-store.test>",
    outDir: flags.out ?? "out",
    slackWebhookUrl: process.env.SLACK_WEBHOOK_URL || undefined,
  };

  if (config.enabledActions.includes("slack") && source === "shopify" && !config.slackWebhookUrl) {
    throw new Error("slack action enabled against a real store but SLACK_WEBHOOK_URL is not set.");
  }

  return config;
}
