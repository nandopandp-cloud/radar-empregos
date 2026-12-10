import "server-only";
import { del, put } from "@vercel/blob";
import { integrations } from "@/lib/env";

/**
 * Original documents go to Vercel Blob (private). Binary files are never
 * stored in Postgres. When Blob is not configured, the extracted text is still
 * saved and the UI states that the original file was not stored.
 */
export async function storeUserFile(userId: string, file: File) {
  if (!integrations().storage) return null;
  const safeName = file.name.replace(/[^\w.\-]+/g, "_").slice(-80);
  const blob = await put(`users/${userId}/documents/${Date.now()}-${safeName}`, file, {
    access: "private",
    addRandomSuffix: true,
    contentType: file.type || undefined,
  });
  return { url: blob.url, pathname: blob.pathname };
}

export async function deleteUserFile(url: string | null) {
  if (!url || !integrations().storage) return;
  await del(url).catch(() => undefined);
}
