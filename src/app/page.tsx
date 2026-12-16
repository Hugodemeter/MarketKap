import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { Icon } from "@/components/Icon";

const FEATURES: [string, string, string][] = [
  ["home", "Tableau de bord", "Valeur, plus-values, dividendes et répartition de tous vos portefeuilles, en un coup d'œil."],
  ["compass", "Explorer les pépites", "Les entreprises de notre univers classées chaque jour selon la méthode Scale Investor."],
  ["chart", "Analyse complète", "Récap, données financières sur 10 ans, ratios, valorisation, graphique et actualités."],
  ["megaphone", "Nos calls", "Les actions présentées personnellement, avec leur thèse, leur objectif et leur suivi."],
];

export default async function Home() {
  if (await getUser()) redirect("/tableau-de-bord");
  return (
    <div className="wrap landing">
      <div>
        <span className="pill acc">Méthode Scale Investor</span>
        <h1 style={{ fontSize: "clamp(34px,5vw,54px)", marginTop: 16 }}>Investissez dans les pépites de demain, en comprenant ce que vous détenez.</h1>
        <p className="mute" style={{ fontSize: 18, maxWidth: "46ch" }}>Suivez vos portefeuilles, découvrez nos sélections et analysez chaque entreprise au même endroit.</p>
        <div className="row" style={{ marginTop: 20 }}>
          <Link className="btn acc" href="/inscription">Créer mon compte</Link>
          <Link className="btn ghost" href="/explorer">Voir l&apos;Explorer</Link>
        </div>
      </div>
      <div className="feat">
        {FEATURES.map(([ic, t, d], i) => (
          <div className={`kpi${i === 0 ? " hi" : ""}`} key={t} style={{ minHeight: 0 }}>
            <div className="k-hd"><span className="k-ic"><Icon name={ic} /></span>{t}</div>
            <p className="sm" style={{ margin: 0, opacity: 0.85 }}>{d}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
