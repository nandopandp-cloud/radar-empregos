import "server-only";
import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  careerFacts,
  careerObjectives,
  education,
  languages,
  professionalProfiles,
  skills,
  workExperiences,
} from "@/lib/db/schema";

/**
 * All reads take the userId resolved from the session by the caller
 * (requireUser / requireUserForAction). Never pass ids from the client.
 */
export async function getProfileBundle(userId: string) {
  const [profile, objectives, experiences, edu, skillRows, langRows, facts] =
    await Promise.all([
      db.query.professionalProfiles.findFirst({
        where: eq(professionalProfiles.userId, userId),
      }),
      db.query.careerObjectives.findFirst({
        where: eq(careerObjectives.userId, userId),
      }),
      db
        .select()
        .from(workExperiences)
        .where(eq(workExperiences.userId, userId))
        .orderBy(
          desc(workExperiences.isCurrent),
          desc(workExperiences.startDate),
          asc(workExperiences.position),
        ),
      db
        .select()
        .from(education)
        .where(eq(education.userId, userId))
        .orderBy(desc(education.endYear)),
      db.select().from(skills).where(eq(skills.userId, userId)).orderBy(asc(skills.name)),
      db.select().from(languages).where(eq(languages.userId, userId)),
      db
        .select()
        .from(careerFacts)
        .where(eq(careerFacts.userId, userId))
        .orderBy(asc(careerFacts.createdAt)),
    ]);
  return {
    profile: profile ?? null,
    objectives: objectives ?? null,
    experiences,
    education: edu,
    skills: skillRows,
    languages: langRows,
    facts,
  };
}

export type ProfileBundle = Awaited<ReturnType<typeof getProfileBundle>>;

export type ProfileProgress = {
  personal: boolean;
  objectives: boolean;
  experiences: boolean;
  skills: boolean;
  interview: boolean;
  percent: number;
};

export function profileProgress(b: ProfileBundle): ProfileProgress {
  const personal = Boolean(b.profile?.fullName && b.profile?.country);
  const objectives = Boolean(b.objectives && b.objectives.targetRoles.length > 0);
  const experiences = b.experiences.length > 0;
  const skillsOk = b.skills.length >= 5;
  const interview = b.facts.some((f) => f.source === "interview");
  const parts = [personal, objectives, experiences, skillsOk, interview];
  return {
    personal,
    objectives,
    experiences,
    skills: skillsOk,
    interview,
    percent: Math.round((parts.filter(Boolean).length / parts.length) * 100),
  };
}
