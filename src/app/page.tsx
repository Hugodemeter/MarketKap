import Link from "next/link";
import { StickyCta } from "@/components/landing/StickyCta";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getUser } from "@/lib/auth";
import { receipts } from "@/lib/receipts";
import { REVIEWS, HERO_RATING } from "@/lib/reviews";
import { FeatureShots, type Feature } from "@/components/landing/FeatureShots";
import { Pricing } from "@/components/landing/Pricing";
import { TileLogo } from "@/components/landing/TileLogo";

export const metadata = { title: "MarketKap · Les meilleures opportunités, avant tout le monde." };

const ico = (d: string) => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: d }} />
);
const IC = {
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/><path d="M4 2C2.8 3.7 2 5.7 2 8"/><path d="M22 8c0-2.3-.8-4.3-2-6"/>',
  wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
  chart: '<path d="M3 3v18h18"/><path d="M7 16v-3M11 16v-6M15 16v-4M19 16V8"/><path d="m7 9 4-3 4 3 5-5"/>',
  sliders: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  user: '<circle cx="10" cy="8" r="4"/><path d="M3 21a7 7 0 0 1 11-5.7"/><path d="m16 19 2 2 4-4"/>',
};

const FEATURES: Feature[] = [
  { icon: IC.bell, title: <>Nos alertes d&apos;achat, en <span style={{ whiteSpace: "nowrap" }}>temps réel</span></>, text: "Accède chaque jour aux actions que nous identifions grâce à notre méthode. Découvre nos opportunités en avant-première et suis nos investissements en temps réel." },
  { icon: IC.wallet, title: "Suis nos actions", text: "Visualise tes positions, tes performances en temps réel, tes transactions et la répartition de tes investissements." },
  { icon: IC.chart, title: "Analyse les entreprises", text: "Accède aux données financières, ratios, résultats trimestriels et analyses détaillées de plus de 8 000 entreprises." },
  { icon: IC.sliders, title: "Optimise tes investissements", text: "Identifie les opportunités, surveille tes positions et prends de meilleures décisions pour faire évoluer ton portefeuille." },
  { icon: IC.user, title: "Fais-toi aider par nos analystes", text: "Un conseiller disponible 24h/24, connecté à ton portefeuille, pour analyser tes investissements, répondre à tes questions et te proposer des recommandations personnalisées selon ta situation et tes objectifs." },
];

// Étape 1 : une notification d'achat arrive sur le téléphone.
function ArtAlert() {
  return (
    <svg viewBox="0 0 300 180" aria-hidden="true"><g fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M30 90H270" strokeDasharray="3 6" opacity=".6" /><rect x="110" y="14" width="80" height="152" rx="18" fill="#0b1550" /><path d="M142 26h16" /><rect x="72" y="62" width="156" height="54" rx="14" fill="#fff" stroke="none" /><circle cx="98" cy="89" r="15" fill="#080B18" stroke="none" /><path d="M91 93c2-2 2-4 2-7a5 5 0 0 1 10 0c0 3 0 5 2 7zM96 96.5a2 2 0 0 0 4 0" strokeWidth="1.6" /><text x="122" y="86" fill="#080B18" stroke="none" fontSize="12" fontWeight="600">Nouvel achat</text><path d="M123 98h62" stroke="#b9bfd0" strokeWidth="3" /><path d="M197 98h14" stroke="#0E2EFF" strokeWidth="3" /><path d="M132 134h36M132 146h24" opacity=".6" /></g></svg>
  );
}
// Étape 2 : l'analyse, avec l'objectif de cours et son horizon.
function ArtThesis() {
  return (
    <svg viewBox="0 0 300 180" aria-hidden="true"><g fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M30 90H270" strokeDasharray="3 6" opacity=".6" /><rect x="86" y="20" width="116" height="140" rx="14" fill="#1230d8" /><text x="102" y="43" fill="#fff" stroke="none" fontSize="11">THÈSE</text><path d="M102 56h84M102 68h66" /><path d="M102 142v-16M116 142v-24M130 142v-34M144 142v-46" strokeWidth="6" /><rect x="160" y="84" width="92" height="46" rx="12" fill="#fff" stroke="none" /><circle cx="180" cy="107" r="10" stroke="#080B18" /><circle cx="180" cy="107" r="4" fill="#0E2EFF" stroke="none" /><text x="197" y="104" fill="#080B18" stroke="none" fontSize="10" fontWeight="600">Objectif</text><text x="197" y="117" fill="#5b6275" stroke="none" fontSize="9">+ horizon</text></g></svg>
  );
}
// Étape 3 : la position suivie dans le temps, de l'achat à la vente.
function ArtFollow() {
  return (
    <svg viewBox="0 0 300 180" aria-hidden="true"><g fill="none" stroke="#161616" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M30 90H270" strokeDasharray="3 6" opacity=".6" /><path d="M52 136L86 116L108 124L146 90L172 100L240 48" /><circle cx="52" cy="136" r="6" fill="#fff" /><circle cx="146" cy="90" r="6" fill="#fff" /><circle cx="240" cy="48" r="14" fill="#fff" stroke="none" /><path d="M233 48l5 5 9-10" /><text x="52" y="159" fill="#161616" stroke="none" fontSize="11" textAnchor="middle">Achat</text><text x="146" y="74" fill="#161616" stroke="none" fontSize="11" textAnchor="middle">Renfort</text><text x="240" y="27" fill="#161616" stroke="none" fontSize="11" textAnchor="middle">Vente</text></g></svg>
  );
}

async function Receipts() {
  const r = await receipts();
  if (r.items.length < 3) return null;
  const half = Math.ceil(r.items.length / 2);
  const rows = r.items.length >= 8 ? [r.items.slice(0, half), r.items.slice(half)] : [r.items];
  // Chaque moitié de la bande doit dépasser la largeur de l'écran pour que le défilement boucle sans trou.
  const fill = (row: typeof r.items) => Array(Math.max(1, Math.ceil(10 / row.length))).fill(row).flat() as typeof r.items;
  const pct = (p: number) => `${p >= 0 ? "+" : "−"}${Math.abs(p * 100).toLocaleString("fr-FR", { maximumFractionDigits: 0 })} %`;
  return (
    <>
      {rows.map(fill).map((row, i) => (
        <div className={`lh-mq${i ? " rev" : ""}`} key={i}>
          <div className="lh-trk">
            {[...row, ...row].map((t, j) => (
              <div className="lh-tile lh-pill" key={j} aria-hidden={j >= row.length}>
                <TileLogo src={t.logo} label={t.code} />
                <div><span>{t.code}</span><b className={t.perf < 0 ? "dn" : ""}>{pct(t.perf)}</b></div>
              </div>
            ))}
          </div>
        </div>
      ))}
      <p className="lh-note">Sélection des meilleures performances, qui ne reflète pas la performance moyenne. Les performances passées ne préjugent pas des performances futures. Investir en Bourse comporte un risque de perte en capital.</p>
    </>
  );
}

// Alertes d'achat réelles envoyées aux membres (valeurs fournies par Hugo).
const HERO_ALERTS = [
  { code: "PANW", date: "28 avril", gain: "+169 %" },
  { code: "FTNT", date: "22 novembre", gain: "+59 %" },
];

export default async function Home() {
  if (await getUser()) redirect("/tableau-de-bord");

  return (
    <div className="lh">
      <section className="lh-w lh-hero sr-hero">
        <div className="srh">
          {HERO_RATING && (
            <div className="srh-rate"><span className="srh-stars" aria-hidden="true">★★★★★</span><span><b>{HERO_RATING.score.toLocaleString("fr-FR")}/5</b> · {HERO_RATING.count.toLocaleString("fr-FR")} avis clients</span></div>
          )}
          <div className="srh-top">
            <h1><span className="srh-l1">Les meilleures opportunités,</span><br /> <em className="srh-grad">avant tout le monde.</em></h1>
            <div className="srh-alerts" aria-label="Exemples d'alertes d'achat envoyées aux membres">
              <div className="srh-live"><i aria-hidden="true" />Alertes en temps réel</div>
              {HERO_ALERTS.map((a) => (
                <div className="srh-al" key={a.code}>
                  <img className="srh-al-ic" src="/brand/mk-logo.png" alt="" width={36} height={36} />
                  <div className="srh-al-b">
                    <div className="srh-al-h"><span>MarketKap</span><span>{a.date}</span></div>
                    <div className="srh-al-t">Alerte d&apos;achat : <b>{a.code}</b></div>
                  </div>
                  <div className="srh-al-g">{a.gain}</div>
                </div>
              ))}
            </div>
          </div>
          <div className="srh-row">
            <p className="lh-sub">Découvre les actions à fort potentiel avant le marché, accède à nos analyses et reçois les opportunités d&apos;achat et de vente en temps réel.</p>
            <div className="srh-act">
              <div className="lh-cta">
                <Link className="lh-btn sr dk" href="#offres">Obtenir l&apos;accès<i className="sr-arr" aria-hidden="true">→</i></Link>
              </div>
              <ul className="lh-trust"><li>Des alertes chaque jour</li><li>Sans engagement</li></ul>
            </div>
          </div>
        </div>
      </section>

      <section id="actions" className="lh-rec">
        <div className="lh-w c lh-rec-h"><h2>Nos performances <em>parlent d&apos;elles-mêmes</em>.</h2></div>
        <Suspense fallback={null}><Receipts /></Suspense>
      </section>

      <section className="lh-w lh-sec">
        <h2>Repère les prochaines actions qui <em>feront parler d&apos;elles</em>.</h2>
        <p className="lh-lead">Ne passe plus des heures à chercher. Notre méthode identifie les entreprises à fort potentiel en avance, pour te les partager en temps réel.</p>
        <div className="lh-three">
          <div className="lh-col"><h3>INVESTIR SEUL</h3><div className="p">Tu cherches seul.</div><ul><li>Des heures de recherche.</li><li>Des opportunités difficiles à repérer.</li><li>Aucune sélection structurée.</li><li>Tu risques de passer à côté des pépites.</li></ul></div>
          <div className="lh-col mk"><h3>MARKETKAP</h3><div className="p">Tu as une longueur d&apos;avance.</div><ul><li className="ok">Les actions à fort potentiel sélectionnées pour toi.</li><li className="ok">Un Stock Pick chaque jour.</li><li className="ok">Un Top Pick chaque semaine.</li><li className="ok">Des analyses pour comprendre chaque opportunité.</li><li className="ok">Le suivi de ton portefeuille en temps réel.</li></ul></div>
          <div className="lh-col"><h3>GESTION PRIVÉE</h3><div className="p">Tu délègues.</div><ul><li>Des frais de gestion élevés.</li><li>Peu de liberté dans tes choix.</li><li>Une sélection que tu ne maîtrises pas.</li><li>Tu dépends de ton gestionnaire.</li></ul></div>
        </div>
        <p className="lh-swipe">Glisse pour comparer</p>
      </section>

      <section className="lh-w lh-sec">
        <h2>Tout ce qu&apos;il faut, <em>rien de plus</em>.</h2>
        <FeatureShots items={FEATURES} />
      </section>

      <section id="offres" className="lh-w lh-sec">
        <div className="lh-pr">
          <h2>Ne passe plus à côté des prochaines <em>pépites boursières</em>.</h2>
          <p className="lh-lead c">Investis sur les meilleures opportunités en avance et suis les investissements de nos experts en temps réel.</p>
          <Pricing />
          <p className="lh-swipe">Glisse pour comparer les offres</p>
          <div className="lh-guar"><span>🔒 Paiement sécurisé</span><span>↺ Résiliable en 1 clic</span><span>✉ Support par e-mail</span></div>
        </div>
      </section>

      <section id="comment" className="lh-w lh-sec c">
        <h2>Un process <em>ultra simple</em>.</h2>
        <div className="lh-pcards">
          <div className="lh-pc"><div className="art a1"><ArtAlert /></div><h3>Reçois l&apos;alerte</h3><p>Dès qu&apos;on achète une action, tu reçois une notification avec le nom, le prix d&apos;achat et notre thèse.</p></div>
          <div className="lh-pc"><div className="art a2"><ArtThesis /></div><h3>Comprends pourquoi</h3><p>Ouvre l&apos;analyse : notre thèse, les chiffres clés, les risques, et l&apos;objectif de cours qu&apos;on vise avec son horizon. Tout est expliqué simplement, en 2&nbsp;minutes.</p></div>
          <div className="lh-pc"><div className="art a3"><ArtFollow /></div><h3>Suis-la avec nous</h3><p>On te prévient à chaque renfort ou vente. Tu suis nos positions et leurs performances en temps réel, en quelques minutes.</p></div>
        </div>
        <p className="lh-swipe">Glisse pour voir les 3 étapes</p>
        <Link className="lh-btn dark big" href="/inscription">Commencer maintenant <span className="arr">→</span></Link>
      </section>

      <section id="avis" className="lh-w lh-sec">
        <h2>Ce qu&apos;en disent <em>nos membres</em>.</h2>
        {REVIEWS.length ? (
          <div className="lh-revs lh-rvmq">
            <div className="lh-rvtrk">
              {[...REVIEWS, ...REVIEWS].map((r, j) => (
                <div className="lh-rv" key={j} aria-hidden={j >= REVIEWS.length}>
                  <div className="st" aria-label={`${r.stars} sur 5`}>{"★".repeat(r.stars)}<span className="off">{"★".repeat(5 - r.stars)}</span></div>
                  <p>« {r.text} »</p>
                  <div className="who"><span><b>{r.name}</b>{r.plan}</span></div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="lh-rv empty"><div className="st">★★★★★</div><p>Les premiers membres rejoignent MarketKap. Leurs avis s&apos;afficheront ici, publiés avec leur accord.</p><Link className="lh-btn ghost" href="/inscription">Créer mon compte</Link></div>
        )}
      </section>


      <section className="lh-w lh-sec c lh-fin">
        <h2>N&apos;investis plus seul.<br /><em>On analyse pour toi.</em></h2>
        <Link className="lh-join" href="/abonnement/choix?offre=premium">Rejoindre<i aria-hidden="true">→</i></Link>
      </section>
      <StickyCta />
    </div>
  );
}
