import type { Metadata } from "next";
import { Suspense } from "react";
import { PageContainer, PageHeader } from "@/components/app/page-header";
import { PageSkeleton } from "@/components/app/page-skeleton";
import { DeleteAccountForm, NameForm, PasswordForm } from "@/components/settings/settings-forms";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Meu cadastro" };

async function Content() {
  const user = await requireUser();
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Dados da conta</CardTitle>
          <CardDescription>Seu nome aparece no painel e nos documentos exportados.</CardDescription>
        </CardHeader>
        <CardContent>
          <NameForm name={user.name} email={user.email} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Senha</CardTitle>
          <CardDescription>Ao alterar, as sessões em outros dispositivos são encerradas.</CardDescription>
        </CardHeader>
        <CardContent>
          <PasswordForm />
        </CardContent>
      </Card>
      <Card className="border-destructive/30">
        <CardHeader>
          <CardTitle className="text-base text-destructive">Excluir conta</CardTitle>
        </CardHeader>
        <CardContent>
          <DeleteAccountForm />
        </CardContent>
      </Card>
    </>
  );
}

export default function AccountPage() {
  return (
    <PageContainer className="max-w-4xl">
      <PageHeader eyebrow="Configurações" title="Meu cadastro" description="Dados de acesso e segurança da sua conta." />
      <Suspense fallback={<PageSkeleton rows={2} />}>
        <Content />
      </Suspense>
    </PageContainer>
  );
}
