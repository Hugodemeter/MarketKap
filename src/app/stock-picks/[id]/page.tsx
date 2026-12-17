import { notFound, redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { requireMember } from "@/lib/billing";
import { getDb, schema } from "@/db";

/** Anciennes adresses de fiche : l'analyse vit désormais dans l'onglet « Notre analyse » de la fiche action. */
export default async function PickRedirect({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireMember();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = await getDb();
  const [c] = await db.select({ symbol: schema.calls.symbol }).from(schema.calls).where(eq(schema.calls.id, id));
  if (!c) notFound();
  redirect(`/actions/${encodeURIComponent(c.symbol)}?onglet=analyse`);
}
