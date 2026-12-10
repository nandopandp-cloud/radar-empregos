import "server-only";

/**
 * Central place to read server-side configuration and to know which external
 * integrations are configured. Pages use `integrations()` to show a clear
 * "pending configuration" state instead of simulating results.
 */
export const env = {
  databaseUrl: process.env.DATABASE_URL ?? "",
  anthropicApiKey: process.env.ANTHROPIC_API_KEY ?? "",
  anthropicModel: process.env.ANTHROPIC_MODEL || "claude-opus-5-5",
  blobToken: process.env.BLOB_READ_WRITE_TOKEN ?? "",
  betterAuthSecret: process.env.BETTER_AUTH_SECRET ?? "",
  betterAuthUrl: process.env.BETTER_AUTH_URL ?? "",
  /** Soft monthly AI budget per user, in USD. 0 disables the limit. */
  aiMonthlyBudgetUsd: Number(process.env.AI_MONTHLY_BUDGET_USD ?? "10"),
};

export type IntegrationStatus = {
  ai: boolean;
  storage: boolean;
  database: boolean;
};

export function integrations(): IntegrationStatus {
  return {
    ai: Boolean(env.anthropicApiKey || process.env.ANTHROPIC_AUTH_TOKEN),
    storage: Boolean(env.blobToken),
    database: Boolean(env.databaseUrl),
  };
}
