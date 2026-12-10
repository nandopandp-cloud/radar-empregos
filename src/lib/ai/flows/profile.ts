import "server-only";
import type { LinkedinSnapshot } from "@/lib/db/schema";
import { generateStructured } from "@/lib/ai/client";
import { CAREER_ANALYST, INTERVIEWER } from "@/lib/ai/prompts";
import {
  interviewTurnSchema,
  linkedinSnapshotSchema,
  resumeExtractionSchema,
  type InterviewTurn,
  type ResumeExtraction,
} from "@/lib/ai/schemas";

const MAX_DOC_CHARS = 120_000;

function guardLength(text: string) {
  if (text.length > MAX_DOC_CHARS) {
    throw new Error(
      `O documento tem ${text.length.toLocaleString("pt-BR")} caracteres; o limite é ${MAX_DOC_CHARS.toLocaleString("pt-BR")}. Envie uma versão mais curta.`,
    );
  }
}

/** Career Profile Analyst — structured extraction from a résumé. */
export async function extractResume(userId: string, text: string): Promise<ResumeExtraction> {
  guardLength(text);
  return generateStructured({
    userId,
    flow: "career_analyst.resume",
    system: CAREER_ANALYST,
    context: `<curriculo>\n${text}\n</curriculo>`,
    prompt:
      "Extraia do currículo acima os dados pessoais, experiências (com responsabilidades, entregas e resultados separados quando o texto permitir), formação/certificações/cursos, competências e idiomas. Datas no formato YYYY-MM. Não invente nada.",
    schema: resumeExtractionSchema,
    effort: "low",
  });
}

/** Parses LinkedIn content (PDF export, pasted text or résumé) into a snapshot. */
export async function extractLinkedinSnapshot(
  userId: string,
  text: string,
  source: string,
): Promise<LinkedinSnapshot> {
  guardLength(text);
  const out = await generateStructured({
    userId,
    flow: "career_analyst.linkedin",
    system: CAREER_ANALYST,
    context: `<conteudo origem="${source}">\n${text}\n</conteudo>`,
    prompt: `Estruture o conteúdo acima como um perfil do LinkedIn. ${
      source === "resume"
        ? "O conteúdo é um currículo: use-o como aproximação do perfil e deixe vazias as seções que não existem em currículos (Em destaque, recomendações)."
        : source === "paste"
          ? "O conteúdo foi copiado da página do perfil no LinkedIn: ignore tudo o que não pertence ao perfil da pessoa (menus, anúncios, 'Pessoas que talvez você conheça', 'Quem seus visitantes também viram', mensagens, análises de visualizações, atividades e publicações). Textos como '…ver mais' indicam trechos cortados: copie o que estiver visível."
          : "O conteúdo veio da exportação em PDF do LinkedIn."
    } Copie textos de headline, sobre e descrições literalmente. Use string vazia, lista vazia ou null quando a informação não estiver presente.`,
    schema: linkedinSnapshotSchema,
    effort: "low",
  });
  return out;
}

/** Adaptive interview turn: extracts facts from the last answer and asks the next question. */
export async function interviewTurn(opts: {
  userId: string;
  candidateContext: string;
  transcript: { role: "assistant" | "user"; content: string }[];
}): Promise<InterviewTurn> {
  const transcript = opts.transcript
    .map((m) => `${m.role === "assistant" ? "Entrevistador" : "Profissional"}: ${m.content}`)
    .join("\n\n");
  return generateStructured({
    userId: opts.userId,
    flow: "career_analyst.interview",
    system: INTERVIEWER,
    context: opts.candidateContext,
    prompt: transcript
      ? `<transcricao>\n${transcript}\n</transcricao>\n\nExtraia os fatos da última resposta do profissional e formule a próxima pergunta.`
      : "Inicie a entrevista. Não há respostas ainda (facts deve ser vazio). Faça a primeira pergunta, a mais valiosa considerando lacunas do histórico e os objetivos.",
    schema: interviewTurnSchema,
    effort: "medium",
    maxTokens: 8000,
  });
}
