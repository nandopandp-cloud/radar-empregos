import { zipSync, strToU8, unzipSync, strFromU8 } from "fflate";
import { describe, expect, it } from "vitest";
import { buildSnapshotFromExport, csvRecords, exportFileKey, parseCsv, type ExportFiles } from "@/lib/linkedin/export";
import { checkProfileText } from "@/lib/linkedin/input-check";
import { completeness } from "@/lib/scoring/quality";

const files: ExportFiles = {
  "profile.csv":
    "﻿First Name,Last Name,Maiden Name,Address,Birth Date,Headline,Summary,Industry,Zip Code,Geo Location,Twitter Handles,Websites,Instant Messengers\n" +
    'Fernando,Exemplo,,,,"Head de Produto e Experiência","Há mais de 15 anos trabalho com Design de Produto.\n\nAtuei em e-commerce, educação e finanças, com ""dados e empatia"".",Design,,"Rio de Janeiro, Brasil",,,\n',
  "positions.csv":
    "Company Name,Title,Description,Location,Started On,Finished On\n" +
    'Jovens Gênios,Head de Produto e Experiência,"Lidero produto e design.\n- Estruturei o time",Rio de Janeiro,Aug 2022,\n' +
    "Ame Digital,Product Design Coordinator,,Rio de Janeiro,Jan 2020,Aug 2022\n",
  "skills.csv": "Name\nGestão de produtos\nLiderança de equipe\nMétricas-chave\n",
  "languages.csv": "Name,Proficiency\nInglês,Full professional proficiency\n",
  "certifications.csv": "Name,Url,Authority,Started On,Finished On,License Number\nCurso de Liderança em Design,,BTX,Jan 2023,,\n",
  "recommendations_received.csv":
    "First Name,Last Name,Company,Job Title,Text,Creation Date,Status\nAna,B,X,PM,\"Ótimo líder\",01/01/24,VISIBLE\nC,D,Y,Dev,Oculta,01/01/24,HIDDEN\n",
};

describe("parseCsv", () => {
  it("handles quotes, escaped quotes, newlines in fields and CRLF", () => {
    expect(parseCsv('a,b\r\n"x, y","linha 1\nlinha 2 ""q"""\r\n')).toEqual([
      ["a", "b"],
      ["x, y", 'linha 1\nlinha 2 "q"'],
    ]);
  });
  it("skips a Notes preamble before the header", () => {
    const rows = csvRecords('Notes:\n"Some explanation"\n\nName\nSQL\n', "name");
    expect(rows).toEqual([{ name: "SQL" }]);
  });
});

describe("buildSnapshotFromExport", () => {
  const { snapshot, rawText, summary } = buildSnapshotFromExport(files);

  it("maps profile fields exactly as published", () => {
    expect(snapshot.headline).toBe("Head de Produto e Experiência");
    expect(snapshot.about).toContain('com "dados e empatia".');
    expect(snapshot.location).toBe("Rio de Janeiro, Brasil");
    expect(snapshot.experiences[0]).toEqual({
      title: "Head de Produto e Experiência",
      company: "Jovens Gênios",
      period: "Aug 2022 – atual · Rio de Janeiro",
      description: "Lidero produto e design.\n- Estruturei o time",
    });
    expect(snapshot.skills).toEqual(["Gestão de produtos", "Liderança de equipe", "Métricas-chave"]);
    expect(snapshot.recommendationsCount).toBe(1);
    expect(summary).toMatchObject({ headline: true, about: true, positions: 2, skills: 3, certifications: 1, languages: 1 });
  });

  it("marks what the export cannot contain instead of treating it as empty", () => {
    expect(snapshot.unavailable).toEqual(["featured", "photo", "banner"]);
    expect(completeness(snapshot).items.map((i) => i.label)).not.toContain("Seção Em destaque utilizada");
  });

  it("produces material that passes the profile check", () => {
    expect(checkProfileText(rawText, "export").ok).toBe(true);
    expect(checkProfileText(buildSnapshotFromExport({ "skills.csv": "Name\nSQL\n" }).rawText, "export").ok).toBe(false);
  });
});

describe("ZIP selection", () => {
  it("keeps only profile files, never messages or connections", () => {
    const zip = zipSync({
      "Basic_LinkedInDataExport_12-09-2026/Profile.csv": strToU8(files["profile.csv"]!),
      "Basic_LinkedInDataExport_12-09-2026/messages.csv": strToU8("FROM,TO,CONTENT\nx,y,segredo\n"),
      "Basic_LinkedInDataExport_12-09-2026/Connections.csv": strToU8("First Name\nZ\n"),
      "Basic_LinkedInDataExport_12-09-2026/Positions.csv": strToU8(files["positions.csv"]!),
    });
    const picked = unzipSync(zip, { filter: (f) => exportFileKey(f.name) !== null });
    expect(Object.keys(picked).map((k) => exportFileKey(k))).toEqual(["profile.csv", "positions.csv"]);
    expect(strFromU8(Object.values(picked)[0])).toContain("Head de Produto");
  });
});
