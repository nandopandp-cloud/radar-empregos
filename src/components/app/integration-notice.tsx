import { AlertTriangleIcon } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { integrations } from "@/lib/env";

/** Server component: clearly states when an external integration is pending. */
export function IntegrationNotice({ require }: { require: ("ai" | "storage")[] }) {
  const status = integrations();
  const missing = require.filter((r) => !status[r]);
  if (!missing.length) return null;
  return (
    <Alert className="border-warning/40 bg-warning-soft/60">
      <AlertTriangleIcon className="text-[oklch(0.55_0.13_70)]" />
      <AlertTitle>Integração pendente</AlertTitle>
      <AlertDescription>
        {missing.includes("ai") && (
          <p>
            A Anthropic API ainda não está configurada (<code>ANTHROPIC_API_KEY</code>). As análises com IA ficam
            indisponíveis — nada é simulado.
          </p>
        )}
        {missing.includes("storage") && (
          <p>
            O Vercel Blob não está configurado (<code>BLOB_READ_WRITE_TOKEN</code>). O texto dos documentos é
            extraído e salvo, mas o arquivo original não é armazenado.
          </p>
        )}
      </AlertDescription>
    </Alert>
  );
}
