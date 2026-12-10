"use client";

import { CheckCircle2Icon, ExternalLinkIcon } from "lucide-react";
import { useState } from "react";
import { FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { buildSnapshotFromExport, exportFileKey, MAX_EXPORT_CHARS, type ExportFiles, type ExportSummary } from "@/lib/linkedin/export";

const DOWNLOAD_URL = "https://www.linkedin.com/mypreferences/d/download-my-data";

/**
 * Opens LinkedIn's data-export ZIP in the browser and keeps only the profile
 * CSVs. Messages, connections and everything else never leave the device.
 */
export function ExportPicker({ error }: { error?: string }) {
  const [files, setFiles] = useState<ExportFiles | null>(null);
  const [summary, setSummary] = useState<ExportSummary | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [reading, setReading] = useState(false);

  async function onSelect(file: File | undefined) {
    setFiles(null);
    setSummary(null);
    setProblem(null);
    if (!file) return;
    setReading(true);
    try {
      const { unzipSync, strFromU8 } = await import("fflate");
      const entries = unzipSync(new Uint8Array(await file.arrayBuffer()), { filter: (f) => exportFileKey(f.name) !== null });
      const picked: ExportFiles = {};
      for (const [name, bytes] of Object.entries(entries)) {
        const key = exportFileKey(name);
        if (key) picked[key] = strFromU8(bytes);
      }
      if (!picked["profile.csv"] && !picked["positions.csv"]) {
        setProblem("Este ZIP não tem os dados do perfil (Profile.csv / Positions.csv). Peça a cópia incluindo Perfil e Cargos.");
        return;
      }
      if (JSON.stringify(picked).length > MAX_EXPORT_CHARS) {
        setProblem("Os dados do perfil são maiores que o limite. Fale com o suporte.");
        return;
      }
      setFiles(picked);
      setSummary(buildSnapshotFromExport(picked).summary);
    } catch {
      setProblem("Não foi possível abrir o arquivo. Envie o ZIP original enviado pelo LinkedIn, sem descompactar.");
    } finally {
      setReading(false);
    }
  }

  const items = summary
    ? [
        ["Headline", summary.headline ? "✓" : "—"],
        ["Sobre", summary.about ? "✓" : "—"],
        ["Experiências", summary.positions],
        ["Competências", summary.skills],
        ["Formação", summary.education],
        ["Certificações", summary.certifications],
        ["Idiomas", summary.languages],
        ["Projetos", summary.projects],
        ["Recomendações", summary.recommendations],
      ]
    : [];

  return (
    <div className="space-y-3">
      <FieldLabel htmlFor="export-zip">Arquivo de dados do LinkedIn (.zip)</FieldLabel>
      <ol className="list-decimal space-y-1 pl-5 text-xs text-muted-foreground">
        <li>
          Abra{" "}
          <a href={DOWNLOAD_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 font-medium text-foreground underline underline-offset-2">
            Obter uma cópia dos seus dados <ExternalLinkIcon className="size-3" />
          </a>{" "}
          no LinkedIn (Configurações → Privacidade de dados).
        </li>
        <li>
          Escolha <strong>“Deseja algo em particular?”</strong> e marque <strong>Perfil, Cargos, Formação acadêmica, Competências,
          Certificações, Idiomas, Recomendações e Projetos</strong>. Clique em <strong>Solicitar arquivo</strong>.
        </li>
        <li>O LinkedIn envia o link por e-mail, normalmente em cerca de 10 minutos. Baixe o ZIP e selecione-o abaixo, sem descompactar.</li>
      </ol>
      <Input id="export-zip" type="file" accept=".zip,application/zip" onChange={(e) => onSelect(e.target.files?.[0])} />
      <input type="hidden" name="exportFiles" value={files ? JSON.stringify(files) : ""} />
      {reading && (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Spinner /> Lendo o arquivo no seu navegador…
        </p>
      )}
      {summary && (
        <div className="rounded-lg border border-success/30 bg-success-soft/40 p-3">
          <p className="mb-2 flex items-center gap-1.5 text-sm font-medium">
            <CheckCircle2Icon className="size-4 text-success" /> Perfil encontrado no arquivo
          </p>
          <dl className="grid grid-cols-3 gap-x-4 gap-y-1 text-xs sm:grid-cols-5">
            {items.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-2">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="font-medium tabular">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      {(problem || error) && <FieldError>{problem ?? error}</FieldError>}
      <FieldDescription>
        É a forma mais completa e precisa: os dados vêm do próprio LinkedIn, campo a campo, sem menus nem anúncios. O arquivo é aberto no seu
        navegador e só os dados do perfil são enviados — mensagens e conexões nunca saem do seu computador.
      </FieldDescription>
    </div>
  );
}
