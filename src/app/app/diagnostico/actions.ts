"use server";

import { and, desc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { runDiagnostic } from "@/lib/ai/flows/diagnostic";
import { actionError, fromZodError, type ActionState } from "@/lib/action-state";
import { db } from "@/lib/db";
import { jobSearches, linkedinProfiles, profileDiagnostics, resumes } from "@/lib/db/schema";
import { integrations } from "@/lib/env";
import { extractFileText, FileExtractionError } from "@/lib/files/extract";
import { getLinkedinSource, saveLinkedinUrl } from "@/lib/data/linkedin";
import { checkProfileText } from "@/lib/linkedin/input-check";
import { requireUserForAction } from "@/lib/session";

/** Accepts "linkedin.com/in/x", "www.linkedin.com/in/x/" or a full URL. */
function normalizeLinkedinUrl(v: string) {
  const withProtocol = /^https?:\/\//i.test(v) ? v : `https://${v.replace(/^\/+/, "")}`;
  return withProtocol.replace(/[?#].*$/, "").replace(/\/+$/, "");
}

const baseSchema = z.object({
  source: z.enum(["pdf", "paste", "resume", "manual"]),
  url: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : normalizeLinkedinUrl(v)))
    .nullable()
    .refine((v) => v === null || /^https?:\/\/([a-z]{2,3}\.)?(www\.)?linkedin\.com\/in\/[^/\s]+/i.test(v), "Use a URL pública do perfil (linkedin.com/in/…)."),
  jobSearchId: z
    .string()
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .pipe(z.uuid().nullable()),
});

export async function createDiagnostic(_: ActionState, formData: FormData): Promise<ActionState> {
  let diagnosticId: string;
  try {
    const user = await requireUserForAction();
    if (!integrations().ai) return { ok: false, error: "A integração com a Anthropic API está pendente. O diagnóstico não pode ser executado." };
    const parsed = baseSchema.safeParse({
      source: formData.get("source"),
      url: formData.get("url") ?? "",
      jobSearchId: formData.get("jobSearchId") ?? "",
    });
    if (!parsed.success) return fromZodError(parsed.error);
    const { source, jobSearchId } = parsed.data;
    const saved = await getLinkedinSource(user.id);
    const url = parsed.data.url ?? saved.url;

    let rawText = "";
    if (source === "pdf") {
      const file = formData.get("file");
      if (!(file instanceof File) || !file.size) return { ok: false, fieldErrors: { file: ["Envie o PDF exportado do LinkedIn."] }, error: "Revise os campos destacados." };
      rawText = (await extractFileText(file)).text;
    } else if (source === "paste") {
      rawText = String(formData.get("content") ?? "").trim();
      if (!rawText) {
        const msg = url
          ? "O LinkedIn não permite ler o perfil a partir do link. Clique em “Abrir meu perfil”, copie a página (Cmd/Ctrl + A, Cmd/Ctrl + C) e cole no campo — ou envie o PDF."
          : "Cole o conteúdo da página do seu perfil.";
        return { ok: false, error: msg, fieldErrors: { content: [msg] } };
      }
    } else if (source === "resume") {
      const resume = await db.query.resumes.findFirst({
        where: eq(resumes.userId, user.id),
        orderBy: desc(resumes.createdAt),
      });
      if (!resume) return { ok: false, error: "Nenhum currículo importado. Envie um em Meu perfil profissional." };
      rawText = resume.extractedText;
    } else {
      const f = (k: string) => String(formData.get(k) ?? "").trim();
      const headline = f("headline");
      const about = f("about");
      const experiences = f("experiences");
      if (!headline && !about && !experiences)
        return { ok: false, fieldErrors: { headline: ["Preencha ao menos headline, sobre ou experiências."] }, error: "Revise os campos destacados." };
      rawText = [
        `Headline: ${headline}`,
        `Sobre:\n${about}`,
        `Experiências:\n${experiences}`,
        `Competências: ${f("skills")}`,
        `Formação: ${f("education")}`,
        `Certificações: ${f("certifications")}`,
        `Idiomas: ${f("languages")}`,
        `Em destaque: ${f("featured")}`,
        `Recomendações recebidas: ${f("recommendations")}`,
      ].join("\n\n");
    }
    if (rawText.length > 120_000) return { ok: false, error: "Conteúdo muito longo (máx. 120.000 caracteres)." };
    // Never analyse a cover page, portfolio or image-only PDF as if it were the profile.
    const check = checkProfileText(rawText, source);
    if (!check.ok) {
      const field = source === "pdf" ? "file" : source === "paste" ? "content" : undefined;
      return { ok: false, error: check.reason, fieldErrors: field ? { [field]: [check.reason!] } : undefined };
    }

    if (jobSearchId) {
      const own = await db.query.jobSearches.findFirst({
        where: and(eq(jobSearches.id, jobSearchId), eq(jobSearches.userId, user.id)),
      });
      if (!own) return { ok: false, error: "Pesquisa de mercado inválida." };
    }

    if (parsed.data.url && parsed.data.url !== saved.url) await saveLinkedinUrl(user.id, parsed.data.url);
    const [snapshot] = await db
      .insert(linkedinProfiles)
      .values({ userId: user.id, url, source, rawText, data: null })
      .returning({ id: linkedinProfiles.id });
    const [diag] = await db
      .insert(profileDiagnostics)
      .values({
        userId: user.id,
        linkedinProfileId: snapshot.id,
        jobSearchId,
        status: "queued",
        progress: "Na fila…",
      })
      .returning({ id: profileDiagnostics.id });
    diagnosticId = diag.id;
    after(() => runDiagnostic(diag.id));
  } catch (e) {
    if (e instanceof FileExtractionError) return { ok: false, error: e.message };
    return actionError(e);
  }
  revalidatePath("/app", "layout");
  redirect(`/app/diagnostico/${diagnosticId}`);
}

/** One click: a new diagnostic from the latest captured content of the user's LinkedIn profile. */
export async function rediagnose(_: ActionState, formData: FormData): Promise<ActionState> {
  let diagnosticId: string;
  try {
    const user = await requireUserForAction();
    if (!integrations().ai) return { ok: false, error: "A integração com a Anthropic API está pendente. O diagnóstico não pode ser executado." };
    const jobSearchId = z
      .string()
      .transform((v) => (v === "" ? null : v))
      .nullable()
      .pipe(z.uuid().nullable())
      .parse(formData.get("jobSearchId") ?? "");
    const { capture } = await getLinkedinSource(user.id);
    if (!capture) return { ok: false, error: "Capture o conteúdo do seu perfil do LinkedIn antes de refazer o diagnóstico." };
    if (jobSearchId) {
      const own = await db.query.jobSearches.findFirst({
        where: and(eq(jobSearches.id, jobSearchId), eq(jobSearches.userId, user.id)),
      });
      if (!own) return { ok: false, error: "Pesquisa de mercado inválida." };
    }
    const [diag] = await db
      .insert(profileDiagnostics)
      .values({ userId: user.id, linkedinProfileId: capture.id, jobSearchId, status: "queued", progress: "Na fila…" })
      .returning({ id: profileDiagnostics.id });
    diagnosticId = diag.id;
    after(() => runDiagnostic(diag.id));
  } catch (e) {
    return actionError(e);
  }
  revalidatePath("/app", "layout");
  redirect(`/app/diagnostico/${diagnosticId}`);
}

export async function retryDiagnostic(id: string): Promise<ActionState> {
  try {
    const user = await requireUserForAction();
    const [row] = await db
      .update(profileDiagnostics)
      .set({ status: "queued", error: null, progress: "Na fila…", startedAt: null, completedAt: null })
      .where(and(eq(profileDiagnostics.id, z.uuid().parse(id)), eq(profileDiagnostics.userId, user.id)))
      .returning({ id: profileDiagnostics.id });
    if (!row) return { ok: false, error: "Diagnóstico não encontrado." };
    after(() => runDiagnostic(row.id));
    revalidatePath("/app", "layout");
    return { ok: true, message: "Diagnóstico reiniciado." };
  } catch (e) {
    return actionError(e);
  }
}

export async function deleteDiagnostic(id: string): Promise<ActionState> {
  try {
    const user = await requireUserForAction();
    await db
      .delete(profileDiagnostics)
      .where(and(eq(profileDiagnostics.id, z.uuid().parse(id)), eq(profileDiagnostics.userId, user.id)));
    revalidatePath("/app", "layout");
    return { ok: true, message: "Diagnóstico removido." };
  } catch (e) {
    return actionError(e);
  }
}
