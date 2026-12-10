import type { Metadata } from "next";
import { Suspense } from "react";
import { asc, eq } from "drizzle-orm";
import { PageContainer, PageHeader } from "@/components/app/page-header";
import { PageSkeleton } from "@/components/app/page-skeleton";
import { LanguagesSection } from "@/components/profile/languages-section";
import { Card, CardContent } from "@/components/ui/card";
import { db } from "@/lib/db";
import { languages } from "@/lib/db/schema";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Idiomas" };

async function Content() {
  const user = await requireUser();
  const rows = await db
    .select({ id: languages.id, language: languages.language, proficiency: languages.proficiency })
    .from(languages)
    .where(eq(languages.userId, user.id))
    .orderBy(asc(languages.createdAt));
  return (
    <Card>
      <CardContent className="pt-6">
        <LanguagesSection items={rows} />
      </CardContent>
    </Card>
  );
}

export default function LanguagesPage() {
  return (
    <PageContainer className="max-w-4xl">
      <PageHeader
        eyebrow="Configurações"
        title="Idiomas"
        description="Idiomas que você domina. Eles entram no seu perfil e ajudam a avaliar vagas internacionais."
      />
      <Suspense fallback={<PageSkeleton rows={1} />}>
        <Content />
      </Suspense>
    </PageContainer>
  );
}
