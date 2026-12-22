import { redirect } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { requireMember } from "@/lib/billing";
import { getDb, schema } from "@/db";
import { MobileToHome } from "@/components/MobileTabs";
import { NewPortfolioButton } from "@/components/PortfolioControls";

export const metadata = { title: "Portefeuilles" };

export default async function Portfolios() {
  const user = await requireMember();
  const db = await getDb();
  const [first] = await db.select({ id: schema.portfolios.id }).from(schema.portfolios).where(eq(schema.portfolios.userId, user.id)).orderBy(asc(schema.portfolios.createdAt)).limit(1);
  if (first) redirect(`/portefeuilles/${first.id}`);
  return (<>
    <MobileToHome />
    <section className="wrap panel empty only-d">
      <h1>Aucun portefeuille</h1>
      <p className="mute">Créez un portefeuille pour y enregistrer vos achats et ventes.</p>
      <NewPortfolioButton />
    </section>
  </>);
}
