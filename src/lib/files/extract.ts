import "server-only";
import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";

export const MAX_UPLOAD_BYTES = 3.9 * 1024 * 1024;

export const ACCEPTED_MIME = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
} as const;

export class FileExtractionError extends Error {}

export function detectKind(file: File): "pdf" | "docx" | null {
  const byMime = ACCEPTED_MIME[file.type as keyof typeof ACCEPTED_MIME];
  if (byMime) return byMime;
  const name = file.name.toLowerCase();
  if (name.endsWith(".pdf")) return "pdf";
  if (name.endsWith(".docx")) return "docx";
  return null;
}

/** Extracts plain text from a PDF or DOCX upload. */
export async function extractFileText(file: File): Promise<{ text: string; kind: "pdf" | "docx" }> {
  const kind = detectKind(file);
  if (!kind) throw new FileExtractionError("Formato não suportado. Envie um arquivo PDF ou DOCX.");
  if (file.size > MAX_UPLOAD_BYTES) throw new FileExtractionError("Arquivo acima de 3,9 MB. Envie uma versão menor (por exemplo, sem imagens).");
  if (file.size === 0) throw new FileExtractionError("Arquivo vazio.");

  const buffer = new Uint8Array(await file.arrayBuffer());
  let text = "";
  try {
    if (kind === "pdf") {
      const pdf = await getDocumentProxy(buffer);
      text = (await extractText(pdf, { mergePages: true })).text;
    } else {
      text = (await mammoth.extractRawText({ buffer: Buffer.from(buffer) })).value;
    }
  } catch {
    throw new FileExtractionError("Não foi possível ler o arquivo. Ele pode estar corrompido ou protegido.");
  }
  text = text.replace(/\u0000/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (text.length < 80) {
    throw new FileExtractionError(
      "Não encontramos texto suficiente no arquivo. Se for um PDF escaneado (imagem), exporte uma versão com texto selecionável.",
    );
  }
  return { text, kind };
}
