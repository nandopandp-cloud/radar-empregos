import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { and, eq, gte, sql } from "drizzle-orm";
import type { z } from "zod";
import { db } from "@/lib/db";
import { aiUsage } from "@/lib/db/schema";
import { env, integrations } from "@/lib/env";

/* -------------------------------------------------------------------------- */
/*                                  Errors                                    */
/* -------------------------------------------------------------------------- */

export class AiNotConfiguredError extends Error {
  constructor() {
    super(
      "A integração com a Anthropic API ainda não está configurada (ANTHROPIC_API_KEY). Nenhuma análise foi simulada.",
    );
    this.name = "AiNotConfiguredError";
  }
}

export class AiBudgetExceededError extends Error {
  constructor(limit: number) {
    super(
      `Limite mensal de uso de IA atingido (US$ ${limit.toFixed(2)}). Ajuste AI_MONTHLY_BUDGET_USD para continuar.`,
    );
    this.name = "AiBudgetExceededError";
  }
}

export class AiOutputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AiOutputError";
  }
}

/** Human-readable message for any error thrown by an AI flow. */
export function describeAiError(error: unknown): string {
  if (
    error instanceof AiNotConfiguredError ||
    error instanceof AiBudgetExceededError ||
    error instanceof AiOutputError
  ) {
    return error.message;
  }
  if (error instanceof Anthropic.AuthenticationError)
    return "Credencial da Anthropic API inválida.";
  if (error instanceof Anthropic.RateLimitError)
    return "Limite de requisições da Anthropic API atingido. Tente novamente em instantes.";
  if (error instanceof Anthropic.BadRequestError)
    return `Requisição recusada pela Anthropic API: ${error.message}`;
  if (error instanceof Anthropic.APIConnectionError)
    return "Não foi possível conectar à Anthropic API.";
  if (error instanceof Anthropic.APIError)
    return `Erro da Anthropic API (${error.status ?? "?"}).`;
  if (error instanceof Error) return error.message;
  return "Erro inesperado.";
}

/* -------------------------------------------------------------------------- */
/*                                  Client                                    */
/* -------------------------------------------------------------------------- */

let client: Anthropic | null = null;

export function getAnthropic(): Anthropic {
  if (!integrations().ai) throw new AiNotConfiguredError();
  client ??= new Anthropic({ maxRetries: 3, timeout: 10 * 60 * 1000 });
  return client;
}

export const MODEL = env.anthropicModel;

/** Server-side fallback on policy refusals (see Anthropic docs). Can be
 *  disabled with ANTHROPIC_FALLBACKS=off for keys without beta access. */
const useFallbacks = process.env.ANTHROPIC_FALLBACKS !== "off";
export function fallbackParams() {
  return useFallbacks
    ? {
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default" as const,
      }
    : {};
}

/* -------------------------------------------------------------------------- */
/*                               Cost control                                 */
/* -------------------------------------------------------------------------- */

/** USD per 1M tokens. Keep in sync with Anthropic pricing. */
const PRICING: Record<
  string,
  { input: number; output: number; cacheRead: number; cacheWrite: number }
> = {
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
};
const WEB_SEARCH_USD_PER_REQUEST = 10 / 1000;

type UsageLike = {
  input_tokens?: number | null;
  output_tokens?: number | null;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
  server_tool_use?: { web_search_requests?: number | null } | null;
};

export function estimateCostUsd(model: string, usage: UsageLike): number {
  const p = PRICING[model] ?? PRICING["claude-opus-5-5"];
  const searches = usage.server_tool_use?.web_search_requests ?? 0;
  return (
    ((usage.input_tokens ?? 0) * p.input +
      (usage.output_tokens ?? 0) * p.output +
      (usage.cache_read_input_tokens ?? 0) * p.cacheRead +
      (usage.cache_creation_input_tokens ?? 0) * p.cacheWrite) /
      1_000_000 +
    searches * WEB_SEARCH_USD_PER_REQUEST
  );
}

export async function recordUsage(
  userId: string,
  flow: string,
  model: string,
  usage: UsageLike,
) {
  await db.insert(aiUsage).values({
    userId,
    flow,
    model,
    inputTokens: usage.input_tokens ?? 0,
    outputTokens: usage.output_tokens ?? 0,
    cacheReadTokens: usage.cache_read_input_tokens ?? 0,
    cacheWriteTokens: usage.cache_creation_input_tokens ?? 0,
    webSearches: usage.server_tool_use?.web_search_requests ?? 0,
    costUsd: estimateCostUsd(model, usage).toFixed(5),
  });
}

export async function monthlySpendUsd(userId: string): Promise<number> {
  const start = new Date();
  start.setUTCDate(1);
  start.setUTCHours(0, 0, 0, 0);
  const [row] = await db
    .select({ total: sql<string>`coalesce(sum(${aiUsage.costUsd}), 0)` })
    .from(aiUsage)
    .where(and(eq(aiUsage.userId, userId), gte(aiUsage.createdAt, start)));
  return Number(row?.total ?? 0);
}

export async function assertBudget(userId: string) {
  const limit = env.aiMonthlyBudgetUsd;
  if (!limit) return;
  const spent = await monthlySpendUsd(userId);
  if (spent >= limit) throw new AiBudgetExceededError(limit);
}

/* -------------------------------------------------------------------------- */
/*                           Structured generation                            */
/* -------------------------------------------------------------------------- */

export type Effort = "low" | "medium" | "high" | "xhigh";

/**
 * One structured call: system prompt (cached) + user content, validated
 * against a Zod schema. Records usage and enforces the monthly budget.
 */
export async function generateStructured<S extends z.ZodType>(opts: {
  userId: string;
  flow: string;
  system: string;
  /** Large, stable context first (cached), then the task. */
  context?: string;
  prompt: string;
  schema: S;
  effort?: Effort;
  maxTokens?: number;
}): Promise<z.infer<S>> {
  await assertBudget(opts.userId);
  const anthropic = getAnthropic();

  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  if (opts.context) {
    content.push({
      type: "text",
      text: opts.context,
      cache_control: { type: "ephemeral" },
    });
  }
  content.push({ type: "text", text: opts.prompt });

  const stream = anthropic.beta.messages.stream({
    model: MODEL,
    max_tokens: opts.maxTokens ?? 32000,
    system: [
      { type: "text", text: opts.system, cache_control: { type: "ephemeral" } },
    ],
    messages: [{ role: "user", content }],
    output_config: {
      effort: opts.effort ?? "medium",
      format: betaZodOutputFormat(opts.schema),
    },
    ...fallbackParams(),
  });
  const message = await stream.finalMessage();
  await recordUsage(opts.userId, opts.flow, message.model, message.usage);

  if (message.stop_reason === "refusal") {
    throw new AiOutputError(
      "A IA recusou processar este conteúdo. Revise o texto enviado e tente novamente.",
    );
  }
  if (message.stop_reason === "max_tokens") {
    throw new AiOutputError(
      "A resposta da IA excedeu o tamanho máximo. Tente novamente com menos conteúdo.",
    );
  }
  const parsed = message.parsed_output as z.infer<S> | null | undefined;
  if (parsed == null) {
    throw new AiOutputError("A IA retornou uma resposta fora do formato esperado.");
  }
  return parsed;
}
