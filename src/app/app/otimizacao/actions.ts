"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { runValidation } from "@/lib/ai/flows/validation";
import { generateSection, prepareTranslation, runOptimization, translateSection } from "@/lib/ai/flows/writer";
import { actionError, fromZodError, type ActionState } from "@/lib/action-state";
import { db } from "@/lib/db";
import {
  careerFacts,
  jobSearches,
  optimizationProjects,
  optimizationVersions,
  optimizedSections,
  profileDiagnostics,
  skills,
} from "@/lib/db/schema";
import { integrations } from "@/lib/env";
import { CONTENT_LANGUAGES } from "@/lib/labels";
import { requireUserForAction } from "@/lib/session";

const ok = (message: string): ActionState => {
  revalidatePath("/app", "layout");
  return { ok: true, message };
};
const aiPending: ActionState = { ok: false, error: "A integração com a Anthropic API está pendente." };

async function ownSection(userId: string, id: string) {
  const section = await db.query.optimizedSections.findFirst({
    where: and(eq(optimizedSections.id, z.uuid().parse(id)), eq(optimizedSections.userId, userId)),
  });
  if (!section) throw new Error("Seção não encontrada.");
  return section;
}

/* -------------------------------- Projects ------------------------------- */

const projectSchema = z.object({
  diagnosticId: z.uuid({ message: "Selecione um diagnóstico concluído." }),
  searchIds: z.array(z.uuid()).max(4, "Selecione no máximo 4 pesquisas."),
  language: z.enum(CONTENT_LANGUAGES as [string, ...string[]]),
  name: z.string().trim().max(120).optional(),
});

export async function createProject(_: ActionState, formData: FormData): Promise<ActionState> {
  let id: string;
  try {
    const user = await requireUserForAction();
    if (!integrations().ai) return aiPending;
    const parsed = projectSchema.safeParse({
      diagnosticId: formData.get("diagnosticId") || undefined,
      searchIds: formData.getAll("searchIds").map(String),
      language: formData.get("language") ?? "pt",
      name: (formData.get("name") as string) || undefined,
    });
    if (!parsed.success) return fromZodError(parsed.error);
    const diag = await db.query.profileDiagnostics.findFirst({
      where: and(
        eq(profileDiagnostics.id, parsed.data.diagnosticId),
        eq(profileDiagnostics.userId, user.id),
        eq(profileDiagnostics.status, "completed"),
      ),
    });
    if (!diag) return { ok: false, error: "Diagnóstico não encontrado ou não concluído." };
    if (parsed.data.searchIds.length) {
      const own = await db
        .select({ id: jobSearches.id })
        .from(jobSearches)
        .where(and(eq(jobSearches.userId, user.id), inArray(jobSearches.id, parsed.data.searchIds)));
      if (own.length !== parsed.data.searchIds.length) return { ok: false, error: "Pesquisa inválida." };
    }
    const [row] = await db
      .insert(optimizationProjects)
      .values({
        userId: user.id,
        name: parsed.data.name || `Otimização de ${new Date().toLocaleDateString("pt-BR")}`,
        diagnosticId: diag.id,
        linkedinProfileId: diag.linkedinProfileId,
        searchIds: parsed.data.searchIds,
        language: parsed.data.language as "pt" | "en" | "es",
        status: "queued",
      })
      .returning({ id: optimizationProjects.id });
    id = row.id;
    after(() => runOptimization(row.id));
  } catch (e) {
    return actionError(e);
  }
  revalidatePath("/app", "layout");
  redirect(`/app/otimizacao/${id}`);
}

export async function retryProject(id: string): Promise<ActionState> {
  try {
    const user = await requireUserForAction();
    if (!integrations().ai) return aiPending;
    const [row] = await db
      .update(optimizationProjects)
      .set({ status: "queued", error: null })
      .where(and(eq(optimizationProjects.id, z.uuid().parse(id)), eq(optimizationProjects.userId, user.id)))
      .returning({ id: optimizationProjects.id });
    if (!row) return { ok: false, error: "Projeto não encontrado." };
    after(() => runOptimization(row.id));
    return ok("Gerando as seções pendentes.");
  } catch (e) {
    return actionError(e);
  }
}

export async function deleteProject(id: string): Promise<ActionState> {
  try {
    const user = await requireUserForAction();
    await db
      .delete(optimizationProjects)
      .where(and(eq(optimizationProjects.id, z.uuid().parse(id)), eq(optimizationProjects.userId, user.id)));
    return ok("Projeto removido.");
  } catch (e) {
    return actionError(e);
  }
}

/* -------------------------------- Sections ------------------------------- */

const contentSchema = z.object({
  id: z.uuid(),
  content: z.string().trim().min(1, "O texto não pode ficar vazio.").max(6000, "Texto muito longo."),
});

export async function saveSectionContent(_: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const user = await requireUserForAction();
    const parsed = contentSchema.safeParse({ id: formData.get("id"), content: formData.get("content") ?? "" });
    if (!parsed.success) return fromZodError(parsed.error);
    const section = await ownSection(user.id, parsed.data.id);
    if (section.content === parsed.data.content) return { ok: true, message: "Nenhuma alteração." };
    await db
      .update(optimizedSections)
      .set({ content: parsed.data.content, status: "draft", approvedAt: null })
      .where(eq(optimizedSections.id, section.id));
    await db.insert(optimizationVersions).values({
      sectionId: section.id,
      projectId: section.projectId,
      userId: user.id,
      content: parsed.data.content,
      event: "user_edit",
    });
    return ok("Edição salva.");
  } catch (e) {
    return actionError(e);
  }
}

export async function setSectionApproval(id: string, approved: boolean): Promise<ActionState> {
  try {
    const user = await requireUserForAction();
    const section = await ownSection(user.id, id);
    if (approved && !section.content.trim()) return { ok: false, error: "Gere ou escreva o conteúdo antes de aprovar." };
    await db
      .update(optimizedSections)
      .set({ status: approved ? "approved" : "draft", approvedAt: approved ? new Date() : null })
      .where(eq(optimizedSections.id, section.id));
    if (approved) {
      await db.insert(optimizationVersions).values({
        sectionId: section.id,
        projectId: section.projectId,
        userId: user.id,
        content: section.content,
        event: "approved",
      });
    }
    return ok(approved ? "Seção aprovada." : "Aprovação removida.");
  } catch (e) {
    return actionError(e);
  }
}

export async function regenerateSection(_: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const user = await requireUserForAction();
    if (!integrations().ai) return aiPending;
    const instructions = z.string().trim().max(600, "Máximo de 600 caracteres.").safeParse(formData.get("instructions") ?? "");
    if (!instructions.success) return fromZodError(instructions.error);
    const section = await ownSection(user.id, String(formData.get("id")));
    await db.update(optimizedSections).set({ status: "generating" }).where(eq(optimizedSections.id, section.id));
    after(() => generateSection(section.id, { instructions: instructions.data, regenerate: true }));
    return ok("Gerando nova versão…");
  } catch (e) {
    return actionError(e);
  }
}

export async function selectHeadline(id: string, index: number): Promise<ActionState> {
  try {
    const user = await requireUserForAction();
    const section = await ownSection(user.id, id);
    const details = section.details as { alternatives: { text: string; rationale: string; keywords: string[] }[]; selected: number } | null;
    const alt = details?.alternatives[index];
    if (section.kind !== "headline" || !alt) return { ok: false, error: "Alternativa inválida." };
    await db
      .update(optimizedSections)
      .set({
        content: alt.text,
        rationale: alt.rationale,
        keywords: alt.keywords,
        details: { ...details, selected: index },
        status: "draft",
        approvedAt: null,
      })
      .where(eq(optimizedSections.id, section.id));
    await db.insert(optimizationVersions).values({
      sectionId: section.id,
      projectId: section.projectId,
      userId: user.id,
      content: alt.text,
      rationale: alt.rationale,
      event: "user_edit",
    });
    return ok("Alternativa selecionada.");
  } catch (e) {
    return actionError(e);
  }
}

export async function translate(id: string, target: string): Promise<ActionState> {
  try {
    const user = await requireUserForAction();
    if (!integrations().ai) return aiPending;
    const lang = z.enum(CONTENT_LANGUAGES as [string, ...string[]]).parse(target) as "pt" | "en" | "es";
    const section = await ownSection(user.id, id);
    if (section.language === lang) return { ok: false, error: "A seção já está neste idioma." };
    const targetId = await prepareTranslation(section.id, lang);
    after(() => translateSection(section.id, lang, targetId).then(() => undefined));
    return ok("Gerando versão localizada… ela aparecerá na aba do idioma.");
  } catch (e) {
    return actionError(e);
  }
}

/** Answers to the writer's questions become confirmed facts, then the section is regenerated. */
export async function answerMissingInfo(_: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const user = await requireUserForAction();
    if (!integrations().ai) return aiPending;
    const section = await ownSection(user.id, String(formData.get("id")));
    const answers = section.missingInfo
      .map((q, i) => ({ q, a: String(formData.get(`answer-${i}`) ?? "").trim().slice(0, 1000) }))
      .filter((x) => x.a.length > 1);
    if (!answers.length) return { ok: false, error: "Responda ao menos uma pergunta." };
    await db.insert(careerFacts).values(
      answers.map(({ q, a }) => ({
        userId: user.id,
        experienceId: section.experienceId,
        kind: "other",
        statement: `${a} (resposta a: ${q})`,
        source: "manual" as const,
      })),
    );
    await db.update(optimizedSections).set({ status: "generating" }).where(eq(optimizedSections.id, section.id));
    after(() => generateSection(section.id, { regenerate: true }));
    return ok("Informações registradas no seu perfil. Gerando nova versão…");
  } catch (e) {
    return actionError(e);
  }
}

/** The user confirms a market skill is true for them: it becomes a profile skill. */
export async function confirmSkill(name: string, category: string): Promise<ActionState> {
  try {
    const user = await requireUserForAction();
    const parsed = z
      .object({ name: z.string().trim().min(1).max(80), category: z.enum(["technical", "leadership", "strategic", "behavioral", "tools"]) })
      .parse({ name, category });
    await db.insert(skills).values({ userId: user.id, ...parsed, source: "manual" }).onConflictDoNothing();
    return ok(`"${parsed.name}" adicionada às suas competências confirmadas.`);
  } catch (e) {
    return actionError(e);
  }
}

/* ------------------------------- Validation ------------------------------ */

export async function startValidation(id: string): Promise<ActionState> {
  try {
    const user = await requireUserForAction();
    if (!integrations().ai) return aiPending;
    const [row] = await db
      .update(optimizationProjects)
      .set({ validationStatus: "queued" })
      .where(and(eq(optimizationProjects.id, z.uuid().parse(id)), eq(optimizationProjects.userId, user.id)))
      .returning({ id: optimizationProjects.id });
    if (!row) return { ok: false, error: "Projeto não encontrado." };
    after(() => runValidation(row.id));
    return ok("Validação iniciada.");
  } catch (e) {
    return actionError(e);
  }
}
