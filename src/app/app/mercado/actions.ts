"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { runComparison, runJobSearch } from "@/lib/ai/flows/market";
import { actionError, fromZodError, type ActionState } from "@/lib/action-state";
import { db } from "@/lib/db";
import { jobSearches, marketInsights } from "@/lib/db/schema";
import { integrations } from "@/lib/env";
import { SENIORITIES, WORK_MODELS } from "@/lib/labels";
import { requireUserForAction } from "@/lib/session";

const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v))
    .nullable();

const searchSchema = z.object({
  role: z.string().trim().min(2, "Informe o cargo.").max(120),
  country: z.string().trim().min(2, "Informe o país.").max(80),
  city: optional(80),
  seniority: z.enum(SENIORITIES as [string, ...string[]]).nullable(),
  workModel: z.enum(WORK_MODELS as [string, ...string[]]).nullable(),
  jobLanguage: optional(40),
  sector: optional(80),
  remoteInternational: z.boolean(),
  targetCount: z.number().int().min(5, "Mínimo de 5 vagas.").max(15, "Máximo de 15 vagas por pesquisa."),
});

export async function createSearch(_: ActionState, formData: FormData): Promise<ActionState> {
  let id: string;
  try {
    const user = await requireUserForAction();
    if (!integrations().ai)
      return { ok: false, error: "A integração com a Anthropic API (pesquisa web) está pendente. Nenhuma pesquisa foi simulada." };
    const countryChoice = String(formData.get("country") ?? "");
    const parsed = searchSchema.safeParse({
      role: formData.get("role") ?? "",
      country: countryChoice === "__other" ? String(formData.get("otherCountry") ?? "") : countryChoice,
      city: formData.get("city") ?? "",
      seniority: (formData.get("seniority") as string) || null,
      workModel: (formData.get("workModel") as string) || null,
      jobLanguage: formData.get("jobLanguage") ?? "",
      sector: formData.get("sector") ?? "",
      remoteInternational: formData.get("remoteInternational") === "on",
      targetCount: Number(formData.get("targetCount") ?? 10),
    });
    if (!parsed.success) return fromZodError(parsed.error);
    const running = await db
      .select({ id: jobSearches.id })
      .from(jobSearches)
      .where(and(eq(jobSearches.userId, user.id), inArray(jobSearches.status, ["queued", "running"])));
    if (running.length >= 2) return { ok: false, error: "Aguarde as pesquisas em andamento terminarem." };

    const [row] = await db
      .insert(jobSearches)
      .values({
        ...(parsed.data as Omit<typeof jobSearches.$inferInsert, "userId">),
        userId: user.id,
        status: "queued",
        progress: { stage: "searching", searches: 0, pagesRead: 0, message: "Na fila…" },
      })
      .returning({ id: jobSearches.id });
    id = row.id;
    after(() => runJobSearch(row.id));
  } catch (e) {
    return actionError(e);
  }
  revalidatePath("/app", "layout");
  redirect(`/app/mercado/${id}`);
}

export async function retrySearch(id: string): Promise<ActionState> {
  try {
    const user = await requireUserForAction();
    const [row] = await db
      .update(jobSearches)
      .set({ status: "queued", error: null, startedAt: null, completedAt: null })
      .where(and(eq(jobSearches.id, z.uuid().parse(id)), eq(jobSearches.userId, user.id)))
      .returning({ id: jobSearches.id });
    if (!row) return { ok: false, error: "Pesquisa não encontrada." };
    after(() => runJobSearch(row.id));
    revalidatePath("/app", "layout");
    return { ok: true, message: "Pesquisa reiniciada." };
  } catch (e) {
    return actionError(e);
  }
}

export async function deleteSearch(id: string): Promise<ActionState> {
  try {
    const user = await requireUserForAction();
    await db.delete(jobSearches).where(and(eq(jobSearches.id, z.uuid().parse(id)), eq(jobSearches.userId, user.id)));
    revalidatePath("/app", "layout");
    return { ok: true, message: "Pesquisa removida." };
  } catch (e) {
    return actionError(e);
  }
}

export async function createComparison(_: ActionState, formData: FormData): Promise<ActionState> {
  let id: string;
  try {
    const user = await requireUserForAction();
    const ids = z
      .array(z.uuid())
      .min(2, "Selecione ao menos duas pesquisas.")
      .max(4, "Selecione no máximo quatro pesquisas.")
      .safeParse(formData.getAll("searchIds").map(String));
    if (!ids.success) return { ok: false, error: ids.error.issues[0]?.message };
    const own = await db
      .select({ id: jobSearches.id })
      .from(jobSearches)
      .where(and(eq(jobSearches.userId, user.id), inArray(jobSearches.id, ids.data), eq(jobSearches.status, "completed")));
    if (own.length !== ids.data.length) return { ok: false, error: "Selecione apenas pesquisas concluídas." };
    const [row] = await db
      .insert(marketInsights)
      .values({ userId: user.id, kind: "comparison", searchIds: ids.data, status: "queued" })
      .returning({ id: marketInsights.id });
    id = row.id;
    after(() => runComparison(row.id));
  } catch (e) {
    return actionError(e);
  }
  revalidatePath("/app", "layout");
  redirect(`/app/mercado/comparar/${id}`);
}

export async function deleteComparison(id: string): Promise<ActionState> {
  try {
    const user = await requireUserForAction();
    await db
      .delete(marketInsights)
      .where(and(eq(marketInsights.id, z.uuid().parse(id)), eq(marketInsights.userId, user.id), eq(marketInsights.kind, "comparison")));
    revalidatePath("/app", "layout");
    return { ok: true, message: "Comparação removida." };
  } catch (e) {
    return actionError(e);
  }
}
