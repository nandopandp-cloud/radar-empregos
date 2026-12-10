import { normalizeText } from "@/lib/text/normalize";

/**
 * Deterministic sanity check of the material sent for a diagnostic, before any
 * AI call. It prevents analysing a cover page, a portfolio or an image-only PDF
 * as if it were the user's LinkedIn profile.
 */

export type ProfileSource = "export" | "pdf" | "paste" | "resume" | "manual";

/** Section headings used by LinkedIn's "Save to PDF" export and profile page, in PT/EN/ES. */
const SECTION_MARKERS: Record<string, string[]> = {
  experience: ["experiencia", "experience", "experiencia profissional"],
  about: ["resumo", "sobre", "summary", "about", "extracto", "acerca de"],
  skills: ["principais competencias", "competencias", "top skills", "skills", "aptitudes principales", "aptitudes"],
  education: ["formacao academica", "education", "educacion", "formacion"],
  languages: ["idiomas", "languages"],
  contact: ["contato", "contact", "contactar", "linkedin.com/in"],
  certifications: ["certificacoes", "certifications", "licencas e certificacoes", "licencas e certificados", "licenses & certifications", "certificaciones"],
};

export const MIN_PROFILE_CHARS = 400;

export type ProfileTextCheck = {
  chars: number;
  sections: string[];
  ok: boolean;
  /** User-facing explanation when not ok. */
  reason?: string;
};

export function detectSections(text: string): string[] {
  const lines = text.split(/\r?\n/).map((l) => normalizeText(l)).filter(Boolean);
  const all = normalizeText(text);
  return Object.entries(SECTION_MARKERS)
    .filter(([key, markers]) =>
      key === "contact"
        ? markers.some((m) => all.includes(m))
        : // Headings stand on their own line (export/page), possibly followed by a counter.
          lines.some((l) => markers.some((m) => l === m || (l.startsWith(`${m} `) && l.length <= m.length + 6))),
    )
    .map(([key]) => key);
}

export function checkProfileText(text: string, source: ProfileSource): ProfileTextCheck {
  const clean = text.replace(/\s+/g, " ").trim();
  const chars = clean.length;
  const sections = detectSections(text);
  if (source === "manual") return { chars, sections, ok: chars > 0 };
  if (source === "export") {
    // Structured official export: what matters is that profile data came in.
    const hasHeadline = /^Headline: \S/m.test(text);
    const hasPosition = /^.+ — .+ \(.*\)$/m.test(text);
    const ok = hasHeadline || hasPosition;
    return ok
      ? { chars, sections, ok }
      : {
          chars,
          sections,
          ok,
          reason:
            "O arquivo não trouxe os dados do perfil (Profile.csv / Positions.csv). Ao pedir a cópia dos dados no LinkedIn, inclua Perfil e Cargos.",
        };
  }

  const what = source === "pdf" ? "deste PDF" : source === "resume" ? "do currículo" : "do conteúdo colado";
  if (chars < MIN_PROFILE_CHARS) {
    return {
      chars,
      sections,
      ok: false,
      reason:
        `Conseguimos ler apenas ${chars} caracteres ${what}, pouco para representar um perfil. ` +
        (source === "pdf"
          ? "Ele não parece ser a exportação do LinkedIn (ou o texto está em imagem). No seu perfil, use Recursos → Salvar como PDF e envie esse arquivo, ou cole o conteúdo da página."
          : "Envie o conteúdo completo do perfil."),
    };
  }
  if (source !== "resume" && !sections.includes("experience") && !sections.includes("about")) {
    return {
      chars,
      sections,
      ok: false,
      reason:
        `O material ${what} não tem as seções de um perfil do LinkedIn (como Resumo/Sobre ou Experiência). ` +
        "Use Recursos → Salvar como PDF no seu perfil, ou copie a página inteira do perfil e cole aqui.",
    };
  }
  return { chars, sections, ok: true };
}

const SOURCE_LABEL: Record<string, string> = {
  export: "exportação oficial de dados do LinkedIn (arquivos estruturados do próprio perfil)",
  pdf: "PDF exportado do LinkedIn",
  paste: "conteúdo copiado da página do perfil",
  resume: "currículo (aproximação do perfil)",
  manual: "preenchimento manual, seção a seção",
};

/** Provenance block given to the AI so it never mistakes "not in the material" for "empty on LinkedIn". */
export function renderProvenance(source: string, rawText: string): string {
  const { chars, sections } = { chars: rawText.replace(/\s+/g, " ").trim().length, sections: detectSections(rawText) };
  const complete = source === "export" || source === "pdf" || source === "paste";
  return [
    "<origem_do_material>",
    `Fonte: ${SOURCE_LABEL[source] ?? source}. Texto analisado: ${chars} caracteres.`,
    sections.length ? `Seções identificadas no material: ${sections.join(", ")}.` : "Nenhum título de seção do LinkedIn foi identificado no material.",
    source === "export"
      ? "Os dados vieram diretamente do LinkedIn, campo a campo: são o conteúdo exato do perfil publicado. Seções ausentes estão de fato vazias no perfil, exceto Em destaque, foto e banner, que a exportação não inclui — não os avalie como vazios."
      : complete
      ? "Uma seção que não aparece aqui pode estar vazia no LinkedIn OU não ter sido capturada. Diga \"não encontrada no material enviado\" e classifique como inferência; só afirme que está vazia no LinkedIn se o material for claramente a exportação completa do perfil."
      : "Este material não é o perfil completo do LinkedIn: seções ausentes devem ser descritas como \"não informadas no material\", nunca como vazias no LinkedIn.",
    "</origem_do_material>",
  ].join("\n");
}
