import { redirect } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { NewPortfolioButton } from "@/components/PortfolioControls";

export const metadata = { title: "Portefeuilles" };

export default async function Portfolios() {
  const user = await requireUser();
  const db = await getDb();
  const [first] = await db.select({ id: schema.portfolios.id }).from(schema.portfolios).where(eq(schema.portfolios.userId, user.id)).orderBy(asc(schema.portfolios.createdAt)).limit(1);
  if (first) redirect(`/portefeuilles/${first.id}`);
  return (
    <section className="wrap panel empty">
      <h1>Aucun portefeuille</h1>
      <p className="mute">Créez un portefeuille pour y enregistrer vos achats et ventes.</p>
      <NewPortfolioButton />
    </section>
  );
}
