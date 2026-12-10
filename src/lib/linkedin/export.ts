/**
 * LinkedIn's official data export ("Get a copy of your data"): a ZIP of CSV
 * files. Only the profile files are read; they are parsed deterministically,
 * so the profile reaches the AI exactly as the user published it — no page
 * noise, no AI extraction step. Isomorphic: runs in the browser (preview) and
 * on the server (source of record).
 */
import type { LinkedinSnapshot } from "@/lib/db/schema";

/** Profile files we read (lower-case basenames). Messages, connections etc. are never read. */
export const EXPORT_FILES = [
  "profile.csv",
  "positions.csv",
  "education.csv",
  "skills.csv",
  "certifications.csv",
  "languages.csv",
  "projects.csv",
  "recommendations_received.csv",
  "courses.csv",
  "honors.csv",
  "publications.csv",
] as const;
export type ExportFileName = (typeof EXPORT_FILES)[number];
export type ExportFiles = Partial<Record<ExportFileName, string>>;

/** Sections the export does not contain; never reported as "empty". */
export const EXPORT_UNAVAILABLE = ["featured", "photo", "banner"] as const;

export const MAX_EXPORT_CHARS = 2_000_000;

export function exportFileKey(path: string): ExportFileName | null {
  const base = path.split("/").pop()?.toLowerCase() ?? "";
  return (EXPORT_FILES as readonly string[]).includes(base) ? (base as ExportFileName) : null;
}

/** RFC 4180 CSV parser (quoted fields, escaped quotes, newlines inside quotes, BOM). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const s = text.replace(/^﻿/, "");
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"') {
        if (s[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && s[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

type Record_ = Record<string, string>;

/** Rows as objects keyed by lower-case header. Skips preamble lines (some exports start with "Notes:"). */
export function csvRecords(text: string | undefined, requiredHeader: string): Record_[] {
  if (!text) return [];
  const rows = parseCsv(text);
  const headerIdx = rows.findIndex((r) => r.some((c) => c.trim().toLowerCase() === requiredHeader));
  if (headerIdx < 0) return [];
  const header = rows[headerIdx].map((h) => h.trim().toLowerCase());
  return rows.slice(headerIdx + 1).map((r) => Object.fromEntries(header.map((h, i) => [h, (r[i] ?? "").trim()])));
}

const join = (...parts: (string | undefined)[]) => parts.map((p) => p?.trim()).filter(Boolean).join(" · ");
const period = (start?: string, end?: string) => (start || end ? `${start || "?"} – ${end || "atual"}` : "");

export type ExportSummary = {
  headline: boolean;
  about: boolean;
  positions: number;
  skills: number;
  education: number;
  certifications: number;
  languages: number;
  projects: number;
  recommendations: number;
};

export function buildSnapshotFromExport(files: ExportFiles): {
  snapshot: LinkedinSnapshot;
  rawText: string;
  summary: ExportSummary;
} {
  const profile = csvRecords(files["profile.csv"], "headline")[0] ?? {};
  const positions = csvRecords(files["positions.csv"], "company name");
  const education = csvRecords(files["education.csv"], "school name");
  const skills = csvRecords(files["skills.csv"], "name").map((r) => r.name).filter(Boolean);
  const certs = csvRecords(files["certifications.csv"], "name");
  const langs = csvRecords(files["languages.csv"], "name");
  const projects = csvRecords(files["projects.csv"], "title");
  const recs = csvRecords(files["recommendations_received.csv"], "text").filter(
    (r) => !r.status || r.status.toUpperCase() === "VISIBLE",
  );
  const courses = csvRecords(files["courses.csv"], "name").map((r) => r.name).filter(Boolean);
  const honors = csvRecords(files["honors.csv"], "title").map((r) => r.title).filter(Boolean);
  const pubs = csvRecords(files["publications.csv"], "name").map((r) => r.name).filter(Boolean);

  const snapshot: LinkedinSnapshot = {
    headline: profile.headline ?? "",
    about: profile.summary ?? "",
    location: profile["geo location"] ?? "",
    experiences: positions.map((p) => ({
      title: p.title ?? "",
      company: p["company name"] ?? "",
      period: join(period(p["started on"], p["finished on"]), p.location),
      description: p.description ?? "",
    })),
    skills,
    featured: [],
    education: education.map((e) => join(e["degree name"], e["school name"], period(e["start date"], e["end date"]), e.notes)),
    certifications: [
      ...certs.map((c) => join(c.name, c.authority, c["started on"])),
      ...courses.map((c) => `Curso: ${c}`),
      ...honors.map((h) => `Prêmio: ${h}`),
    ],
    languages: langs.map((l) => join(l.name, l.proficiency)),
    projects: [
      ...projects.map((p) => join(p.title, period(p["started on"], p["finished on"]), p.description)),
      ...pubs.map((p) => `Publicação: ${p}`),
    ],
    recommendationsCount: files["recommendations_received.csv"] ? recs.length : null,
    hasCustomPhoto: null,
    hasCustomBanner: null,
    unavailable: [...EXPORT_UNAVAILABLE],
  };

  const rawText = [
    "Exportação oficial de dados do LinkedIn",
    `Headline: ${snapshot.headline}`,
    `Localização: ${snapshot.location}`,
    "Resumo",
    snapshot.about,
    "Experiência",
    ...snapshot.experiences.map((e) => `${e.title} — ${e.company} (${e.period})\n${e.description}`),
    "Competências",
    snapshot.skills.join(", "),
    "Formação acadêmica",
    ...snapshot.education,
    "Certificações",
    ...snapshot.certifications,
    "Idiomas",
    ...snapshot.languages,
    "Projetos",
    ...(snapshot.projects ?? []),
    `Recomendações recebidas: ${snapshot.recommendationsCount ?? "não incluídas no arquivo"}`,
  ].join("\n");

  return {
    snapshot,
    rawText,
    summary: {
      headline: Boolean(snapshot.headline),
      about: Boolean(snapshot.about),
      positions: snapshot.experiences.length,
      skills: skills.length,
      education: education.length,
      certifications: certs.length,
      languages: langs.length,
      projects: projects.length,
      recommendations: recs.length,
    },
  };
}
