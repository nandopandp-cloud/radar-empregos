/** Portuguese labels for enums shown in the UI and in AI context. */
export const SENIORITY_LABELS = {
  intern: "Estágio",
  junior: "Júnior",
  mid: "Pleno",
  senior: "Sênior",
  lead: "Lead / Especialista",
  manager: "Gerente",
  head: "Head",
  director: "Diretor(a)",
  vp: "VP",
  c_level: "C-Level",
} as const;
export type Seniority = keyof typeof SENIORITY_LABELS;
export const SENIORITIES = Object.keys(SENIORITY_LABELS) as Seniority[];

export const WORK_MODEL_LABELS = {
  onsite: "Presencial",
  hybrid: "Híbrido",
  remote: "Remoto",
} as const;
export type WorkModel = keyof typeof WORK_MODEL_LABELS;
export const WORK_MODELS = Object.keys(WORK_MODEL_LABELS) as WorkModel[];

export const PROFICIENCY_LABELS = {
  basic: "Básico",
  intermediate: "Intermediário",
  advanced: "Avançado",
  fluent: "Fluente",
  native: "Nativo",
} as const;
export type Proficiency = keyof typeof PROFICIENCY_LABELS;
export const PROFICIENCIES = Object.keys(PROFICIENCY_LABELS) as Proficiency[];

export const SKILL_CATEGORY_LABELS = {
  technical: "Técnicas",
  leadership: "Liderança",
  strategic: "Estratégicas",
  behavioral: "Comportamentais",
  tools: "Ferramentas e metodologias",
} as const;
export type SkillCategory = keyof typeof SKILL_CATEGORY_LABELS;
export const SKILL_CATEGORIES = Object.keys(SKILL_CATEGORY_LABELS) as SkillCategory[];

export const CONTENT_LANGUAGE_LABELS = {
  pt: "Português",
  en: "Inglês",
  es: "Espanhol",
} as const;
export type ContentLanguage = keyof typeof CONTENT_LANGUAGE_LABELS;
export const CONTENT_LANGUAGES = Object.keys(CONTENT_LANGUAGE_LABELS) as ContentLanguage[];

export const CURRENCIES = ["EUR", "USD", "BRL", "GBP", "CHF"] as const;

export const PRIORITY_COUNTRIES = ["Portugal", "Espanha", "Brasil"] as const;
export const OTHER_COUNTRIES = [
  "Alemanha",
  "Países Baixos",
  "Irlanda",
  "Reino Unido",
  "França",
  "Estados Unidos",
  "Canadá",
  "México",
  "Argentina",
  "Chile",
  "Colômbia",
] as const;

export const FACT_KIND_LABELS: Record<string, string> = {
  achievement: "Conquista",
  metric: "Indicador",
  leadership: "Liderança",
  scope: "Escopo",
  decision: "Decisão",
  skill: "Competência",
  other: "Outro",
};

export const SECTION_KIND_LABELS = {
  headline: "Headline",
  about: "Sobre",
  experience: "Experiência",
  skills: "Competências",
  other: "Outras seções",
} as const;

export const WRITING_TONES = {
  professional: {
    label: "Profissional equilibrado",
    description: "Claro e cordial, sem exageros.",
    instruction: "Tom profissional equilibrado: claro, cordial e objetivo, sem superlativos.",
  },
  direct: {
    label: "Direto e objetivo",
    description: "Frases curtas, foco em fatos e resultados.",
    instruction: "Tom direto: frases curtas, verbos de ação, foco em fatos e resultados; evite adjetivos.",
  },
  executive: {
    label: "Executivo",
    description: "Visão estratégica, escopo e impacto no negócio.",
    instruction: "Tom executivo: enfatize visão estratégica, escopo de atuação, liderança e impacto no negócio, sem jargão vazio.",
  },
  warm: {
    label: "Próximo e humano",
    description: "Primeira pessoa, mais narrativo.",
    instruction: "Tom próximo: primeira pessoa, narrativo e humano, mantendo a credibilidade profissional.",
  },
} as const;
export type WritingTone = keyof typeof WRITING_TONES;
export const WRITING_TONE_KEYS = Object.keys(WRITING_TONES) as WritingTone[];
