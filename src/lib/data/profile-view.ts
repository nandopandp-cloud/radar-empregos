import "server-only";
import { and, desc, eq } from "drizzle-orm";
import type { ResumeExtraction } from "@/lib/ai/schemas";
import { db } from "@/lib/db";
import { interviewSessions, resumes } from "@/lib/db/schema";
import { getProfileBundle, profileProgress } from "./profile";

/** Serializable props for the profile screens. */
export async function getProfileView(userId: string) {
  const [bundle, resumeRows, interview] = await Promise.all([
    getProfileBundle(userId),
    db.select().from(resumes).where(eq(resumes.userId, userId)).orderBy(desc(resumes.createdAt)).limit(5),
    db.query.interviewSessions.findFirst({
      where: and(eq(interviewSessions.userId, userId)),
      orderBy: desc(interviewSessions.updatedAt),
    }),
  ]);
  const expLabel = new Map(bundle.experiences.map((e) => [e.id, `${e.title} — ${e.company}`]));
  return {
    progress: profileProgress(bundle),
    onboarded: Boolean(bundle.profile?.onboardingCompletedAt),
    personal: {
      fullName: bundle.profile?.fullName ?? "",
      country: bundle.profile?.country ?? "",
      city: bundle.profile?.city ?? "",
      currentTitle: bundle.profile?.currentTitle ?? "",
      summary: bundle.profile?.summary ?? "",
    },
    objectives: {
      targetRoles: bundle.objectives?.targetRoles ?? [],
      areas: bundle.objectives?.areas ?? [],
      seniority: bundle.objectives?.seniority ?? null,
      countries: bundle.objectives?.countries ?? [],
      workModels: bundle.objectives?.workModels ?? [],
      openToRelocation: bundle.objectives?.openToRelocation ?? false,
      salaryMin: bundle.objectives?.salaryMin ?? null,
      salaryMax: bundle.objectives?.salaryMax ?? null,
      salaryCurrency: bundle.objectives?.salaryCurrency ?? null,
      salaryPeriod: bundle.objectives?.salaryPeriod ?? "year",
    },
    experiences: bundle.experiences.map((e) => ({
      ...e,
      createdAt: undefined,
      updatedAt: undefined,
      factsCount: bundle.facts.filter((f) => f.experienceId === e.id).length,
    })),
    education: bundle.education.map(({ id, kind, institution, title, field, startYear, endYear }) => ({
      id,
      kind,
      institution,
      title,
      field,
      startYear,
      endYear,
    })),
    skills: bundle.skills.map(({ id, name, category, source }) => ({ id, name, category, source })),
    languages: bundle.languages.map(({ id, language, proficiency }) => ({ id, language, proficiency })),
    facts: bundle.facts.map((f) => ({
      id: f.id,
      kind: f.kind,
      statement: f.statement,
      source: f.source,
      experienceLabel: f.experienceId ? (expLabel.get(f.experienceId) ?? null) : null,
    })),
    resumes: resumeRows.map((r) => ({
      id: r.id,
      fileName: r.fileName,
      sizeBytes: r.sizeBytes,
      stored: Boolean(r.blobUrl),
      parseStatus: r.parseStatus,
      parseError: r.parseError,
      parsed: (r.parsed as ResumeExtraction | null) ?? null,
      importedAt: r.importedAt?.toISOString() ?? null,
      createdAt: r.createdAt.toISOString(),
    })),
    interview: interview && interview.status !== "archived"
      ? { status: interview.status, messages: interview.messages.map(({ role, content }) => ({ role, content })) }
      : null,
  };
}
export type ProfileView = Awaited<ReturnType<typeof getProfileView>>;
