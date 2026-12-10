import "server-only";
import { desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { linkedinProfiles, professionalProfiles } from "@/lib/db/schema";
import { checkProfileText, type ProfileSource } from "@/lib/linkedin/input-check";

/**
 * The user's LinkedIn profile as the app knows it: the saved link plus the most
 * recent captured content that passes the material check. Re-running a
 * diagnostic always starts from this capture.
 */
export async function getLinkedinSource(userId: string) {
  const [profile, captures] = await Promise.all([
    db.query.professionalProfiles.findFirst({
      where: eq(professionalProfiles.userId, userId),
      columns: { linkedinUrl: true },
    }),
    db
      .select({
        id: linkedinProfiles.id,
        url: linkedinProfiles.url,
        source: linkedinProfiles.source,
        rawText: linkedinProfiles.rawText,
        createdAt: linkedinProfiles.createdAt,
      })
      .from(linkedinProfiles)
      .where(eq(linkedinProfiles.userId, userId))
      .orderBy(desc(linkedinProfiles.createdAt))
      .limit(20),
  ]);
  const latest = captures
    .filter((c) => c.source !== "resume")
    .map((c) => ({ ...c, check: checkProfileText(c.rawText, c.source as ProfileSource) }))
    .find((c) => c.check.ok);
  return {
    url: profile?.linkedinUrl ?? latest?.url ?? null,
    capture: latest
      ? {
          id: latest.id,
          source: latest.source,
          createdAt: latest.createdAt,
          chars: latest.check.chars,
          sections: latest.check.sections,
        }
      : null,
  };
}

export async function saveLinkedinUrl(userId: string, url: string) {
  const existing = await db.query.professionalProfiles.findFirst({
    where: eq(professionalProfiles.userId, userId),
    columns: { id: true },
  });
  if (existing) {
    await db.update(professionalProfiles).set({ linkedinUrl: url }).where(eq(professionalProfiles.id, existing.id));
  } else {
    await db.insert(professionalProfiles).values({ userId, linkedinUrl: url });
  }
}
