import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";

const FEATURES = [
  ["Vos portefeuilles", "Enregistrez achats et ventes : positions, PRU, plus-values, dividendes et répartition sont calculés pour vous."],
  ["Analyse graphique", "Cours sur 10 ans en ligne ou en bougies, moyennes mobiles 50 et 200 jours, volume et RSI."],
  ["Fondamentaux sur 10 ans", "Chiffre d'affaires, bénéfices, free cash flow, marges, ROIC, dividendes, rachats d'actions et dette."],
  ["Valorisation", "Ratios clés et calculateur DCF avec scénarios pessimiste, central et optimiste."],
];

export default async function Home() {
  if (await getUser()) redirect("/portefeuilles");
  return (
    <>
      <section className="band">
        <div className="wrap landing">
          <div>
            <h1>Investissez en comprenant ce que vous détenez.</h1>
            <p className="mute" style={{ fontSize: 18, maxWidth: "48ch" }}>Suivez vos portefeuilles et analysez chaque entreprise : chiffres, graphiques et valorisation au même endroit.</p>
            <div className="row" style={{ marginTop: 20 }}>
              <Link className="btn acc" href="/inscription">Créer un compte gratuit</Link>
              <Link className="btn ghost" href="/actions">Explorer les actions</Link>
            </div>
          </div>
          <div className="feat">
            {FEATURES.map(([t, d]) => <div className="panel" key={t}><h3>{t}</h3><p className="mute sm" style={{ margin: "6px 0 0" }}>{d}</p></div>)}
          </div>
        </div>
      </section>
    </>
  );
}
