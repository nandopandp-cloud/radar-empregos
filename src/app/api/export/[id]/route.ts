import { and, asc, eq } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { optimizationProjects, optimizedSections } from "@/lib/db/schema";
import { exportFileName, renderProfileMarkdown } from "@/lib/export";
import { CONTENT_LANGUAGES, type ContentLanguage } from "@/lib/labels";

/** Downloads the optimized profile (Markdown or plain text). Session and ownership are checked here. */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session) return new Response("Não autenticado.", { status: 401 });

  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Não encontrado.", { status: 404 });
  const project = await db.query.optimizationProjects.findFirst({
    where: and(eq(optimizationProjects.id, id), eq(optimizationProjects.userId, session.user.id)),
    columns: { id: true, name: true, language: true },
  });
  if (!project) return new Response("Não encontrado.", { status: 404 });

  const requested = req.nextUrl.searchParams.get("lang");
  const language = (CONTENT_LANGUAGES as string[]).includes(requested ?? "") ? (requested as ContentLanguage) : project.language;
  const format = req.nextUrl.searchParams.get("format") === "txt" ? "txt" : "md";

  const sections = await db
    .select()
    .from(optimizedSections)
    .where(
      and(
        eq(optimizedSections.projectId, project.id),
        eq(optimizedSections.userId, session.user.id),
        eq(optimizedSections.language, language),
      ),
    )
    .orderBy(asc(optimizedSections.position), asc(optimizedSections.createdAt));

  let body = renderProfileMarkdown({ name: project.name, language, sections });
  if (format === "txt") body = body.replace(/^#{1,6} /gm, "");

  return new Response(body, {
    headers: {
      "Content-Type": format === "txt" ? "text/plain; charset=utf-8" : "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="${exportFileName(project.name, language, format)}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
