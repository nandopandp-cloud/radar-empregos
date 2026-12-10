/**
 * Multi-user isolation: every server action resolves the user from the session
 * (mocked here) and must never read or change another user's data, even when
 * given that data's ids.
 */
import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDb } from "../support/test-db";

const h = vi.hoisted(() => ({
  currentUser: null as null | { id: string; name: string; email: string },
  scheduled: [] as unknown[],
}));

vi.mock("@/lib/db", async () => {
  const { db } = await createTestDb();
  return { db };
});
vi.mock("@/lib/session", () => ({
  UnauthorizedError: class extends Error {},
  requireUserForAction: async () => {
    if (!h.currentUser) throw new Error("Sessão expirada. Entre novamente.");
    return h.currentUser;
  },
  requireUser: async () => h.currentUser,
  getCurrentUser: async () => h.currentUser,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/server", () => ({ after: (fn: unknown) => h.scheduled.push(fn) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { url });
  },
}));
vi.mock("@/lib/auth", () => ({
  auth: { api: { getSession: async () => (h.currentUser ? { user: h.currentUser } : null) } },
}));

const { db } = await import("@/lib/db");
const schema = await import("@/lib/db/schema");
const profile = await import("@/app/app/perfil/actions");
const optimization = await import("@/app/app/otimizacao/actions");
const market = await import("@/app/app/mercado/actions");
const diagnostic = await import("@/app/app/diagnostico/actions");
const { GET: exportRoute } = await import("@/app/api/export/[id]/route");

const ana = { id: "user-ana", name: "Ana", email: "ana@example.test" };
const bruno = { id: "user-bruno", name: "Bruno", email: "bruno@example.test" };
const as = (u: typeof ana | null) => (h.currentUser = u);
const form = (data: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(data)) f.append(k, v);
  return f;
};

let sectionId: string;
let projectId: string;

beforeAll(async () => {
  await db.insert(schema.users).values([ana, bruno]);
  const [snap] = await db
    .insert(schema.linkedinProfiles)
    .values({ userId: ana.id, source: "paste", rawText: "Headline antiga" })
    .returning();
  const [project] = await db
    .insert(schema.optimizationProjects)
    .values({ userId: ana.id, name: "Projeto da Ana", linkedinProfileId: snap.id, status: "completed" })
    .returning();
  projectId = project.id;
  const [section] = await db
    .insert(schema.optimizedSections)
    .values({
      projectId,
      userId: ana.id,
      kind: "headline",
      language: "pt",
      label: "Headline",
      content: "Head of Product | SaaS B2B",
      status: "draft",
      missingInfo: ["Quantas pessoas você liderou?"],
    })
    .returning();
  sectionId = section.id;
});

beforeEach(() => {
  h.scheduled.length = 0;
});

describe("authentication", () => {
  it("rejects actions without a session", async () => {
    as(null);
    const res = await optimization.setSectionApproval(sectionId, true);
    expect(res.ok).toBe(false);
  });
});

describe("profile data", () => {
  it("validates input and stores experiences under the session user", async () => {
    as(ana);
    const invalid = await profile.saveExperience({}, form({ company: "", title: "" }));
    expect(invalid.ok).toBe(false);
    expect(invalid.fieldErrors?.company).toBeDefined();

    const ok = await profile.saveExperience({}, form({ company: "Acme", title: "PM", startDate: "2020-01", endDate: "2019-01" }));
    expect(ok.fieldErrors?.endDate).toBeDefined();

    expect((await profile.saveExperience({}, form({ company: "Acme", title: "PM", startDate: "2020-01" }))).ok).toBe(true);
    const rows = await db.select().from(schema.workExperiences);
    expect(rows).toHaveLength(1);
    expect(rows[0].userId).toBe(ana.id);
  });

  it("does not let another user edit or delete it", async () => {
    const [exp] = await db.select().from(schema.workExperiences);
    as(bruno);
    const edit = await profile.saveExperience({}, form({ id: exp.id, company: "Hacked", title: "X" }));
    expect(edit.ok).toBe(false);
    await profile.deleteExperience(exp.id);
    const [still] = await db.select().from(schema.workExperiences).where(eq(schema.workExperiences.id, exp.id));
    expect(still.company).toBe("Acme");
  });
});

describe("optimized sections", () => {
  it("are invisible to other users", async () => {
    as(bruno);
    expect((await optimization.saveSectionContent({}, form({ id: sectionId, content: "Invadido" }))).ok).toBe(false);
    expect((await optimization.setSectionApproval(sectionId, true)).ok).toBe(false);
    expect((await optimization.regenerateSection({}, form({ id: sectionId, instructions: "" }))).ok).toBe(false);
    expect((await optimization.answerMissingInfo({}, form({ id: sectionId, "answer-0": "Mil pessoas" }))).ok).toBe(false);
    await optimization.deleteProject(projectId);
    expect(h.scheduled).toHaveLength(0);

    const [s] = await db.select().from(schema.optimizedSections).where(eq(schema.optimizedSections.id, sectionId));
    expect(s.content).toBe("Head of Product | SaaS B2B");
    expect(s.status).toBe("draft");
    expect(await db.select().from(schema.careerFacts)).toHaveLength(0);
    expect(await db.select().from(schema.optimizationProjects)).toHaveLength(1);
  });

  it("keep a version history of the owner's edits and approvals", async () => {
    as(ana);
    expect((await optimization.saveSectionContent({}, form({ id: sectionId, content: "Head of Product | SaaS B2B | Lisboa" }))).ok).toBe(true);
    expect((await optimization.setSectionApproval(sectionId, true)).ok).toBe(true);
    const versions = await db.select().from(schema.optimizationVersions).where(eq(schema.optimizationVersions.sectionId, sectionId));
    expect(versions.map((v) => v.event).sort()).toEqual(["approved", "user_edit"]);
    const [s] = await db.select().from(schema.optimizedSections).where(eq(schema.optimizedSections.id, sectionId));
    expect(s.status).toBe("approved");
    expect(s.approvedAt).not.toBeNull();
  });

  it("turn the owner's answers into confirmed facts before regenerating", async () => {
    as(ana);
    const res = await optimization.answerMissingInfo({}, form({ id: sectionId, "answer-0": "Liderei 12 pessoas" }));
    expect(res.ok).toBe(true);
    const facts = await db.select().from(schema.careerFacts);
    expect(facts).toHaveLength(1);
    expect(facts[0]).toMatchObject({ userId: ana.id, source: "manual" });
    expect(facts[0].statement).toContain("Liderei 12 pessoas");
    expect(h.scheduled).toHaveLength(1);
  });
});

describe("market searches", () => {
  it("validate parameters and stay scoped to the creator", async () => {
    as(ana);
    const bad = await market.createSearch({}, form({ role: "PM", country: "Portugal", targetCount: "50" }));
    expect(bad.fieldErrors?.targetCount).toBeDefined();

    await expect(market.createSearch({}, form({ role: "Product Manager", country: "Portugal", targetCount: "10" }))).rejects.toMatchObject({
      url: expect.stringMatching(/^\/app\/mercado\//),
    });
    expect(h.scheduled).toHaveLength(1);
    const [search] = await db.select().from(schema.jobSearches);
    expect(search).toMatchObject({ userId: ana.id, role: "Product Manager", status: "queued" });

    as(bruno);
    await market.deleteSearch(search.id);
    expect(await db.select().from(schema.jobSearches)).toHaveLength(1);
  });
});

describe("export route", () => {
  const call = (lang = "pt") =>
    exportRoute(Object.assign(new Request(`http://test/api/export/${projectId}?lang=${lang}`), {
      nextUrl: new URL(`http://test/api/export/${projectId}?lang=${lang}`),
    }) as never, { params: Promise.resolve({ id: projectId }) });

  it("requires a session and ownership", async () => {
    as(null);
    expect((await call()).status).toBe(401);
    as(bruno);
    expect((await call()).status).toBe(404);
  });

  it("returns the owner's approved text as a download", async () => {
    as(ana);
    const res = await call();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-disposition")).toContain("attachment");
    expect(await res.text()).toContain("Head of Product | SaaS B2B | Lisboa");
  });
});

describe("diagnostic from the LinkedIn profile", () => {
  const filler = "Liderei times de design e produto, estruturando processos e métricas de experiência. ".repeat(6);
  const profilePage = `Sobre\n${filler}\nExperiência\nHead de Produto e Experiência\nJovens Gênios · Tempo integral\n${filler}`;

  it("rejects material that is not a profile, without calling the AI", async () => {
    as(ana);
    const res = await diagnostic.createDiagnostic({}, form({ source: "paste", url: "", jobSearchId: "", content: "VISUALIZAR CV" }));
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/caracteres/);
    expect(h.scheduled).toHaveLength(0);
  });

  it("explains that the link alone cannot be read", async () => {
    as(ana);
    const res = await diagnostic.createDiagnostic({}, form({ source: "paste", url: "linkedin.com/in/ana", jobSearchId: "", content: "" }));
    expect(res.error).toMatch(/não permite ler o perfil a partir do link/);
  });

  it("saves the profile link with the first capture", async () => {
    as(ana);
    await expect(
      diagnostic.createDiagnostic({}, form({ source: "paste", url: "linkedin.com/in/ana/", jobSearchId: "", content: profilePage })),
    ).rejects.toMatchObject({ url: expect.stringMatching(/^\/app\/diagnostico\//) });
    const [p] = await db.select().from(schema.professionalProfiles).where(eq(schema.professionalProfiles.userId, ana.id));
    expect(p.linkedinUrl).toBe("https://linkedin.com/in/ana");
  });

  it("re-runs in one click from the latest valid capture, skipping invalid ones", async () => {
    as(ana);
    const [valid] = await db
      .select()
      .from(schema.linkedinProfiles)
      .where(eq(schema.linkedinProfiles.rawText, profilePage.trim()));
    // A later, invalid capture (e.g. a CV cover page) must not become the source.
    await db.insert(schema.linkedinProfiles).values({ userId: ana.id, source: "pdf", rawText: "VISUALIZAR CV" });
    await expect(diagnostic.rediagnose({}, form({ jobSearchId: "" }))).rejects.toMatchObject({ url: expect.any(String) });
    const diags = await db.select().from(schema.profileDiagnostics).where(eq(schema.profileDiagnostics.userId, ana.id));
    expect(diags).toHaveLength(2);
    expect(diags.every((d) => d.linkedinProfileId === valid.id)).toBe(true);
  });

  it("never uses another user's capture", async () => {
    as(bruno);
    const res = await diagnostic.rediagnose({}, form({ jobSearchId: "" }));
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/Capture o conteúdo/);
  });
});

describe("diagnostic from LinkedIn's official data export", () => {
  it("stores the structured profile directly, without the AI extraction step", async () => {
    as(ana);
    const exportFiles = JSON.stringify({
      "Profile.csv": "First Name,Last Name,Headline,Summary,Geo Location\nAna,X,Head de Produto,Resumo da Ana,Lisboa\n",
      "Positions.csv": "Company Name,Title,Description,Location,Started On,Finished On\nAcme,Head de Produto,Liderou o time,Lisboa,Jan 2020,\n",
      "messages.csv": "FROM,TO,CONTENT\nx,y,não deve ser lido\n",
    });
    await expect(
      diagnostic.createDiagnostic({}, form({ source: "export", url: "", jobSearchId: "", exportFiles })),
    ).rejects.toMatchObject({ url: expect.stringMatching(/^\/app\/diagnostico\//) });
    const [capture] = await db
      .select()
      .from(schema.linkedinProfiles)
      .where(eq(schema.linkedinProfiles.source, "export"));
    expect(capture.userId).toBe(ana.id);
    expect(capture.data).toMatchObject({ headline: "Head de Produto", about: "Resumo da Ana", location: "Lisboa" });
    expect(capture.rawText).not.toContain("não deve ser lido");
  });

  it("asks for the ZIP when nothing was selected", async () => {
    as(ana);
    const res = await diagnostic.createDiagnostic({}, form({ source: "export", url: "", jobSearchId: "", exportFiles: "" }));
    expect(res.fieldErrors?.exportFiles).toBeDefined();
  });
});
