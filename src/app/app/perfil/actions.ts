"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { describeAiError } from "@/lib/ai/client";
import { renderCandidateContext } from "@/lib/ai/context";
import { extractResume, interviewTurn } from "@/lib/ai/flows/profile";
import type { ResumeExtraction } from "@/lib/ai/schemas";
import { actionError, fromZodError, type ActionState } from "@/lib/action-state";
import { getProfileBundle } from "@/lib/data/profile";
import { db } from "@/lib/db";
import {
  careerFacts,
  careerObjectives,
  education,
  interviewSessions,
  languages,
  professionalProfiles,
  resumes,
  skills,
  workExperiences,
  type InterviewMessage,
} from "@/lib/db/schema";
import { extractFileText, FileExtractionError } from "@/lib/files/extract";
import { deleteUserFile, storeUserFile } from "@/lib/files/storage";
import { CURRENCIES, PROFICIENCIES, SENIORITIES, SKILL_CATEGORIES, WORK_MODELS } from "@/lib/labels";
import { requireUserForAction } from "@/lib/session";
import { normalizeText } from "@/lib/text/normalize";

const done = (message: string, data?: Record<string, unknown>): ActionState => {
  revalidatePath("/app", "layout");
  return { ok: true, message, data };
};

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Máximo de ${max} caracteres.`)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional()
    .transform((v) => v ?? null);

const list = (max = 20) =>
  z
    .array(z.string().trim().min(1).max(120))
    .max(max, `Máximo de ${max} itens.`)
    .transform((v) => [...new Set(v)]);

/* ------------------------------- Personal ------------------------------- */

const personalSchema = z.object({
  fullName: z.string().trim().min(2, "Informe seu nome completo.").max(120),
  country: z.string().trim().min(2, "Informe o país de residência.").max(80),
  city: optionalText(80),
  currentTitle: optionalText(140),
  summary: optionalText(2000),
});

export async function savePersonal(_: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const user = await requireUserForAction();
    const parsed = personalSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return fromZodError(parsed.error);
    await db
      .insert(professionalProfiles)
      .values({ userId: user.id, ...parsed.data })
      .onConflictDoUpdate({ target: professionalProfiles.userId, set: parsed.data });
    return done("Dados pessoais salvos.");
  } catch (e) {
    return actionError(e);
  }
}

/* ------------------------------ Objectives ------------------------------ */

const objectivesSchema = z
  .object({
    targetRoles: list(10).refine((v) => v.length > 0, "Informe ao menos um cargo desejado."),
    areas: list(10),
    seniority: z.enum(SENIORITIES as [string, ...string[]]).nullable(),
    countries: list(12),
    workModels: z.array(z.enum(WORK_MODELS as [string, ...string[]])),
    openToRelocation: z.boolean(),
    salaryMin: z.number().int().nonnegative().nullable(),
    salaryMax: z.number().int().nonnegative().nullable(),
    salaryCurrency: z.enum(CURRENCIES).nullable(),
    salaryPeriod: z.enum(["month", "year"]),
  })
  .refine((v) => v.salaryMin == null || v.salaryMax == null || v.salaryMax >= v.salaryMin, {
    message: "O valor máximo deve ser maior que o mínimo.",
    path: ["salaryMax"],
  });

const numOrNull = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").replace(/\D/g, "");
  return s ? Number(s) : null;
};

export async function saveObjectives(_: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const user = await requireUserForAction();
    const parsed = objectivesSchema.safeParse({
      targetRoles: formData.getAll("targetRoles").map(String),
      areas: formData.getAll("areas").map(String),
      seniority: (formData.get("seniority") as string) || null,
      countries: formData.getAll("countries").map(String),
      workModels: formData.getAll("workModels").map(String),
      openToRelocation: formData.get("openToRelocation") === "on",
      salaryMin: numOrNull(formData.get("salaryMin")),
      salaryMax: numOrNull(formData.get("salaryMax")),
      salaryCurrency: (formData.get("salaryCurrency") as string) || null,
      salaryPeriod: formData.get("salaryPeriod") === "month" ? "month" : "year",
    });
    if (!parsed.success) return fromZodError(parsed.error);
    const values = parsed.data as typeof careerObjectives.$inferInsert;
    await db
      .insert(careerObjectives)
      .values({ ...values, userId: user.id })
      .onConflictDoUpdate({ target: careerObjectives.userId, set: values });
    return done("Objetivos salvos.");
  } catch (e) {
    return actionError(e);
  }
}

/* ------------------------------ Experiences ----------------------------- */

const monthRe = /^\d{4}-(0[1-9]|1[0-2])$/;
const monthOrNull = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .refine((v) => v === null || monthRe.test(v), "Use o formato AAAA-MM.");

const experienceSchema = z
  .object({
    id: z.uuid().optional(),
    company: z.string().trim().min(1, "Informe a empresa.").max(140),
    title: z.string().trim().min(1, "Informe o cargo.").max(140),
    location: optionalText(120),
    startDate: monthOrNull,
    endDate: monthOrNull,
    isCurrent: z.boolean(),
    companyContext: optionalText(1500),
    responsibilities: optionalText(4000),
    deliveries: optionalText(4000),
    results: optionalText(4000),
    technologies: list(40),
    competencies: list(40),
    peopleLed: z.number().int().min(0).max(100000).nullable(),
  })
  .refine((v) => !v.startDate || !v.endDate || v.endDate >= v.startDate, {
    message: "A data de término deve ser posterior ao início.",
    path: ["endDate"],
  });

const splitList = (v: FormDataEntryValue | null) =>
  String(v ?? "")
    .split(/[,;\n]/)
    .map((s) => s.trim())
    .filter(Boolean);

export async function saveExperience(_: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const user = await requireUserForAction();
    const parsed = experienceSchema.safeParse({
      id: (formData.get("id") as string) || undefined,
      company: formData.get("company") ?? "",
      title: formData.get("title") ?? "",
      location: formData.get("location") ?? "",
      startDate: formData.get("startDate") ?? "",
      endDate: formData.get("isCurrent") === "on" ? "" : (formData.get("endDate") ?? ""),
      isCurrent: formData.get("isCurrent") === "on",
      companyContext: formData.get("companyContext") ?? "",
      responsibilities: formData.get("responsibilities") ?? "",
      deliveries: formData.get("deliveries") ?? "",
      results: formData.get("results") ?? "",
      technologies: splitList(formData.get("technologies")),
      competencies: splitList(formData.get("competencies")),
      peopleLed: numOrNull(formData.get("peopleLed")),
    });
    if (!parsed.success) return fromZodError(parsed.error);
    const { id, startDate, endDate, ...rest } = parsed.data;
    const values = {
      ...rest,
      startDate: startDate ? `${startDate}-01` : null,
      endDate: endDate ? `${endDate}-01` : null,
    };
    if (id) {
      const updated = await db
        .update(workExperiences)
        .set(values)
        .where(and(eq(workExperiences.id, id), eq(workExperiences.userId, user.id)))
        .returning({ id: workExperiences.id });
      if (!updated.length) return { ok: false, error: "Experiência não encontrada." };
    } else {
      await db.insert(workExperiences).values({ ...values, userId: user.id });
    }
    return done("Experiência salva.");
  } catch (e) {
    return actionError(e);
  }
}

export async function deleteExperience(id: string): Promise<ActionState> {
  try {
    const user = await requireUserForAction();
    await db
      .delete(workExperiences)
      .where(and(eq(workExperiences.id, z.uuid().parse(id)), eq(workExperiences.userId, user.id)));
    return done("Experiência removida.");
  } catch (e) {
    return actionError(e);
  }
}

/* ------------------------------- Education ------------------------------ */

const year = z.number().int().min(1950).max(2100).nullable();
const educationSchema = z.object({
  id: z.uuid().optional(),
  kind: z.enum(["degree", "certification", "course"]),
  institution: z.string().trim().min(1, "Informe a instituição.").max(160),
  title: z.string().trim().min(1, "Informe o título.").max(200),
  field: optionalText(160),
  startYear: year,
  endYear: year,
  credentialUrl: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .refine((v) => v === null || /^https?:\/\//.test(v), "URL inválida."),
});

export async function saveEducation(_: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const user = await requireUserForAction();
    const parsed = educationSchema.safeParse({
      id: (formData.get("id") as string) || undefined,
      kind: formData.get("kind") ?? "degree",
      institution: formData.get("institution") ?? "",
      title: formData.get("title") ?? "",
      field: formData.get("field") ?? "",
      startYear: numOrNull(formData.get("startYear")),
      endYear: numOrNull(formData.get("endYear")),
      credentialUrl: formData.get("credentialUrl") ?? "",
    });
    if (!parsed.success) return fromZodError(parsed.error);
    const { id, ...values } = parsed.data;
    if (id) {
      await db
        .update(education)
        .set(values)
        .where(and(eq(education.id, id), eq(education.userId, user.id)));
    } else {
      await db.insert(education).values({ ...values, userId: user.id });
    }
    return done("Formação salva.");
  } catch (e) {
    return actionError(e);
  }
}

export async function deleteEducation(id: string): Promise<ActionState> {
  try {
    const user = await requireUserForAction();
    await db.delete(education).where(and(eq(education.id, z.uuid().parse(id)), eq(education.userId, user.id)));
    return done("Item removido.");
  } catch (e) {
    return actionError(e);
  }
}

/* -------------------------------- Skills -------------------------------- */

const skillSchema = z.object({
  names: z.array(z.string().trim().min(1).max(80)).min(1, "Informe ao menos uma competência.").max(30),
  category: z.enum(SKILL_CATEGORIES as [string, ...string[]]),
});

export async function addSkills(_: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const user = await requireUserForAction();
    const parsed = skillSchema.safeParse({
      names: splitList(formData.get("names")),
      category: formData.get("category") ?? "technical",
    });
    if (!parsed.success) return fromZodError(parsed.error);
    await db
      .insert(skills)
      .values(
        parsed.data.names.map((name) => ({
          userId: user.id,
          name,
          category: parsed.data.category as (typeof skills.$inferInsert)["category"],
        })),
      )
      .onConflictDoNothing();
    return done("Competências adicionadas.");
  } catch (e) {
    return actionError(e);
  }
}

export async function deleteSkill(id: string): Promise<ActionState> {
  try {
    const user = await requireUserForAction();
    await db.delete(skills).where(and(eq(skills.id, z.uuid().parse(id)), eq(skills.userId, user.id)));
    return done("Competência removida.");
  } catch (e) {
    return actionError(e);
  }
}

/* ------------------------------- Languages ------------------------------ */

const languageSchema = z.object({
  language: z.string().trim().min(2, "Informe o idioma.").max(60),
  proficiency: z.enum(PROFICIENCIES as [string, ...string[]]),
});

export async function saveLanguage(_: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const user = await requireUserForAction();
    const parsed = languageSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return fromZodError(parsed.error);
    const proficiency = parsed.data.proficiency as (typeof languages.$inferInsert)["proficiency"];
    const [existing] = await db
      .select({ id: languages.id })
      .from(languages)
      .where(and(eq(languages.userId, user.id), sql`lower(${languages.language}) = lower(${parsed.data.language})`));
    if (existing) {
      await db.update(languages).set({ proficiency }).where(eq(languages.id, existing.id));
    } else {
      await db.insert(languages).values({ userId: user.id, language: parsed.data.language, proficiency });
    }
    return done("Idioma salvo.");
  } catch (e) {
    return actionError(e);
  }
}

export async function deleteLanguage(id: string): Promise<ActionState> {
  try {
    const user = await requireUserForAction();
    await db.delete(languages).where(and(eq(languages.id, z.uuid().parse(id)), eq(languages.userId, user.id)));
    return done("Idioma removido.");
  } catch (e) {
    return actionError(e);
  }
}

/* -------------------------------- Résumé -------------------------------- */

async function parseResumeInBackground(resumeId: string, userId: string, text: string) {
  try {
    await db.update(resumes).set({ parseStatus: "running" }).where(eq(resumes.id, resumeId));
    const parsed = await extractResume(userId, text);
    await db.update(resumes).set({ parsed, parseStatus: "completed", parseError: null }).where(eq(resumes.id, resumeId));
  } catch (error) {
    await db
      .update(resumes)
      .set({ parseStatus: "failed", parseError: describeAiError(error) })
      .where(eq(resumes.id, resumeId));
  }
}

export async function uploadResume(_: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const user = await requireUserForAction();
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Selecione um arquivo PDF ou DOCX." };
    const { text } = await extractFileText(file);
    const stored = await storeUserFile(user.id, file);
    const [row] = await db
      .insert(resumes)
      .values({
        userId: user.id,
        fileName: file.name.slice(0, 200),
        mimeType: file.type || "application/octet-stream",
        sizeBytes: file.size,
        blobUrl: stored?.url ?? null,
        blobPathname: stored?.pathname ?? null,
        extractedText: text,
        parseStatus: "queued",
      })
      .returning({ id: resumes.id });
    after(() => parseResumeInBackground(row.id, user.id, text));
    return done("Currículo enviado. A análise começou.", { resumeId: row.id });
  } catch (e) {
    if (e instanceof FileExtractionError) return { ok: false, error: e.message };
    return actionError(e);
  }
}

export async function retryResumeParse(id: string): Promise<ActionState> {
  try {
    const user = await requireUserForAction();
    const row = await db.query.resumes.findFirst({
      where: and(eq(resumes.id, z.uuid().parse(id)), eq(resumes.userId, user.id)),
    });
    if (!row) return { ok: false, error: "Currículo não encontrado." };
    await db.update(resumes).set({ parseStatus: "queued", parseError: null }).where(eq(resumes.id, row.id));
    after(() => parseResumeInBackground(row.id, user.id, row.extractedText));
    return done("Nova análise iniciada.");
  } catch (e) {
    return actionError(e);
  }
}

export async function deleteResume(id: string): Promise<ActionState> {
  try {
    const user = await requireUserForAction();
    const [row] = await db
      .delete(resumes)
      .where(and(eq(resumes.id, z.uuid().parse(id)), eq(resumes.userId, user.id)))
      .returning();
    if (row) await deleteUserFile(row.blobUrl);
    return done("Currículo removido.");
  } catch (e) {
    return actionError(e);
  }
}

const importSchema = z.object({
  resumeId: z.uuid(),
  personal: z.boolean(),
  experiences: z.array(z.number().int().min(0)),
  education: z.array(z.number().int().min(0)),
  skills: z.array(z.number().int().min(0)),
  languages: z.array(z.number().int().min(0)),
});

const toMonth = (v: string | null) => (v && /^\d{4}-\d{2}$/.test(v) ? `${v}-01` : v && /^\d{4}$/.test(v) ? `${v}-01-01` : null);

/** Imports the items the user selected from the parsed résumé. */
export async function importResume(input: z.input<typeof importSchema>): Promise<ActionState> {
  try {
    const user = await requireUserForAction();
    const sel = importSchema.parse(input);
    const row = await db.query.resumes.findFirst({
      where: and(eq(resumes.id, sel.resumeId), eq(resumes.userId, user.id)),
    });
    if (!row?.parsed) return { ok: false, error: "Currículo ainda não analisado." };
    const p = row.parsed as ResumeExtraction;
    const pick = <T,>(arr: T[], idx: number[]) => idx.map((i) => arr[i]).filter(Boolean) as T[];

    await db.transaction(async (tx) => {
      if (sel.personal) {
        const values = {
          fullName: p.fullName ?? undefined,
          country: p.country ?? undefined,
          city: p.city ?? undefined,
          currentTitle: p.currentTitle ?? undefined,
          summary: p.summary ?? undefined,
        };
        await tx
          .insert(professionalProfiles)
          .values({ userId: user.id, ...values })
          .onConflictDoUpdate({
            target: professionalProfiles.userId,
            set: Object.fromEntries(Object.entries(values).filter(([, v]) => v !== undefined)),
          });
      }
      const existing = await tx
        .select({ company: workExperiences.company, title: workExperiences.title })
        .from(workExperiences)
        .where(eq(workExperiences.userId, user.id));
      const exists = (c: string, t: string) =>
        existing.some((e) => normalizeText(e.company) === normalizeText(c) && normalizeText(e.title) === normalizeText(t));
      const exps = pick(p.experiences, sel.experiences).filter((e) => !exists(e.company, e.title));
      if (exps.length) {
        await tx.insert(workExperiences).values(
          exps.map((e, i) => ({
            userId: user.id,
            company: e.company.slice(0, 140),
            title: e.title.slice(0, 140),
            location: e.location,
            startDate: toMonth(e.startDate),
            endDate: e.isCurrent ? null : toMonth(e.endDate),
            isCurrent: e.isCurrent,
            companyContext: e.companyContext,
            responsibilities: e.responsibilities,
            deliveries: e.deliveries,
            results: e.results,
            technologies: e.technologies.slice(0, 40),
            competencies: e.competencies.slice(0, 40),
            peopleLed: e.peopleLed != null ? Math.round(e.peopleLed) : null,
            source: "resume" as const,
            position: i,
          })),
        );
      }
      const edus = pick(p.education, sel.education);
      if (edus.length) {
        await tx.insert(education).values(
          edus.map((e) => ({
            userId: user.id,
            kind: e.kind,
            institution: e.institution.slice(0, 160),
            title: e.title.slice(0, 200),
            field: e.field,
            startYear: e.startYear,
            endYear: e.endYear,
            source: "resume" as const,
          })),
        );
      }
      const sk = pick(p.skills, sel.skills);
      if (sk.length) {
        await tx
          .insert(skills)
          .values(sk.map((s) => ({ userId: user.id, name: s.name.slice(0, 80), category: s.category, source: "resume" as const })))
          .onConflictDoNothing();
      }
      const lg = pick(p.languages, sel.languages);
      for (const l of lg) {
        await tx
          .insert(languages)
          .values({ userId: user.id, language: l.language.slice(0, 60), proficiency: l.proficiency })
          .onConflictDoNothing();
      }
      await tx.update(resumes).set({ importedAt: new Date() }).where(eq(resumes.id, row.id));
    });
    return done("Informações importadas para o seu perfil.");
  } catch (e) {
    return actionError(e);
  }
}

/* ------------------------------- Interview ------------------------------ */

async function activeSession(userId: string) {
  const s = await db.query.interviewSessions.findFirst({
    where: and(eq(interviewSessions.userId, userId), eq(interviewSessions.status, "active")),
  });
  return s ?? null;
}

export async function startInterview(): Promise<ActionState> {
  try {
    const user = await requireUserForAction();
    const existing = await activeSession(user.id);
    if (existing?.messages.length) return done("Entrevista retomada.");
    const bundle = await getProfileBundle(user.id);
    const turn = await interviewTurn({ userId: user.id, candidateContext: renderCandidateContext(bundle), transcript: [] });
    const messages: InterviewMessage[] = [
      { role: "assistant", content: turn.nextQuestion, at: new Date().toISOString() },
    ];
    if (existing) {
      await db.update(interviewSessions).set({ messages }).where(eq(interviewSessions.id, existing.id));
    } else {
      await db.insert(interviewSessions).values({ userId: user.id, messages });
    }
    return done("Entrevista iniciada.");
  } catch (e) {
    return { ok: false, error: describeAiError(e) };
  }
}

const answerSchema = z.object({
  answer: z.string().trim().min(2, "Escreva sua resposta.").max(4000, "Resposta muito longa (máx. 4.000 caracteres)."),
});

export async function answerInterview(_: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const user = await requireUserForAction();
    const parsed = answerSchema.safeParse({ answer: formData.get("answer") ?? "" });
    if (!parsed.success) return fromZodError(parsed.error);
    const session = await activeSession(user.id);
    if (!session) return { ok: false, error: "Nenhuma entrevista ativa." };

    const transcript: InterviewMessage[] = [
      ...session.messages,
      { role: "user", content: parsed.data.answer, at: new Date().toISOString() },
    ];
    const bundle = await getProfileBundle(user.id);
    const turn = await interviewTurn({
      userId: user.id,
      candidateContext: renderCandidateContext(bundle),
      transcript: transcript.map(({ role, content }) => ({ role, content })),
    });

    const byCompany = (company: string | null) => {
      if (!company) return null;
      const n = normalizeText(company);
      return bundle.experiences.find((e) => normalizeText(e.company) === n || normalizeText(e.company).includes(n))?.id ?? null;
    };
    if (turn.facts.length) {
      await db.insert(careerFacts).values(
        turn.facts.map((f) => ({
          userId: user.id,
          kind: f.kind,
          statement: f.statement.slice(0, 600),
          experienceId: byCompany(f.company),
          source: "interview" as const,
        })),
      );
    }
    const messages: InterviewMessage[] = turn.done
      ? [
          ...transcript,
          {
            role: "assistant",
            content:
              "Obrigado! Já tenho evidências suficientes para fortalecer seu perfil. Revise os fatos registrados abaixo — você pode remover qualquer um que não esteja correto.",
            at: new Date().toISOString(),
          },
        ]
      : [...transcript, { role: "assistant", content: turn.nextQuestion, at: new Date().toISOString() }];
    await db
      .update(interviewSessions)
      .set({ messages, status: turn.done ? "completed" : "active" })
      .where(eq(interviewSessions.id, session.id));
    return done(turn.facts.length ? `${turn.facts.length} fato(s) registrado(s).` : "Resposta registrada.");
  } catch (e) {
    return { ok: false, error: describeAiError(e) };
  }
}

export async function finishInterview(): Promise<ActionState> {
  try {
    const user = await requireUserForAction();
    await db
      .update(interviewSessions)
      .set({ status: "completed" })
      .where(and(eq(interviewSessions.userId, user.id), eq(interviewSessions.status, "active")));
    return done("Entrevista encerrada.");
  } catch (e) {
    return actionError(e);
  }
}

export async function restartInterview(): Promise<ActionState> {
  try {
    const user = await requireUserForAction();
    await db
      .update(interviewSessions)
      .set({ status: "archived" })
      .where(and(eq(interviewSessions.userId, user.id), eq(interviewSessions.status, "completed")));
    return startInterview();
  } catch (e) {
    return actionError(e);
  }
}

const factSchema = z.object({
  statement: z.string().trim().min(5, "Descreva o fato.").max(600),
  kind: z.enum(["achievement", "metric", "leadership", "scope", "decision", "skill", "other"]),
  experienceId: z.uuid().nullable(),
});

export async function addFact(_: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const user = await requireUserForAction();
    const parsed = factSchema.safeParse({
      statement: formData.get("statement") ?? "",
      kind: formData.get("kind") ?? "other",
      experienceId: (formData.get("experienceId") as string) || null,
    });
    if (!parsed.success) return fromZodError(parsed.error);
    if (parsed.data.experienceId) {
      const own = await db.query.workExperiences.findFirst({
        where: and(eq(workExperiences.id, parsed.data.experienceId), eq(workExperiences.userId, user.id)),
      });
      if (!own) return { ok: false, error: "Experiência inválida." };
    }
    await db.insert(careerFacts).values({ ...parsed.data, userId: user.id, source: "manual" });
    return done("Fato adicionado.");
  } catch (e) {
    return actionError(e);
  }
}

export async function deleteFact(id: string): Promise<ActionState> {
  try {
    const user = await requireUserForAction();
    await db.delete(careerFacts).where(and(eq(careerFacts.id, z.uuid().parse(id)), eq(careerFacts.userId, user.id)));
    return done("Fato removido.");
  } catch (e) {
    return actionError(e);
  }
}

export async function completeOnboarding(): Promise<ActionState> {
  try {
    const user = await requireUserForAction();
    await db
      .insert(professionalProfiles)
      .values({ userId: user.id, onboardingCompletedAt: new Date() })
      .onConflictDoUpdate({ target: professionalProfiles.userId, set: { onboardingCompletedAt: new Date() } });
    return done("Perfil configurado.");
  } catch (e) {
    return actionError(e);
  }
}
