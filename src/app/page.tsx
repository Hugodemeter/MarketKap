import Link from "next/link";
import { StickyCta } from "@/components/landing/StickyCta";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getUser } from "@/lib/auth";
import { receipts } from "@/lib/receipts";
import { REVIEWS, HERO_RATING } from "@/lib/reviews";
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

const FEATURES: [string, string, string, boolean?][] = [
  [IC.wallet, "Suis ton portefeuille", "Visualise tes positions, tes performances en temps réel, tes transactions et la répartition de tes investissements."],
  [IC.chart, "Analyse les entreprises", "Accède aux données financières, ratios, résultats trimestriels et analyses détaillées de plus de 8 000 entreprises."],
  [IC.sliders, "Optimise tes investissements", "Identifie les opportunités, surveille tes positions et prends de meilleures décisions pour faire évoluer ton portefeuille."],
  [IC.user, "Ton conseiller personnel", "Un conseiller disponible 24h/24, connecté à ton portefeuille, pour analyser tes investissements, répondre à tes questions et te proposer des recommandations personnalisées selon ta situation et tes objectifs.", true],
];

const FAQ: [string, string][] = [
  ["Est-ce un conseil en investissement ?", "Non. MarketKap est un outil pédagogique : il t'aide à appliquer une méthode et à comprendre ton portefeuille. Tu restes seul décideur, et investir en Bourse comporte un risque de perte en capital."],
  ["Qu'est-ce qui est gratuit ?", "Le compte gratuit donne accès à ton portefeuille et ton P&L en temps réel, aux fiches et analyses de 20 000 actifs, aux anciens Stock Picks, à la Watchlist et aux données financières. Premium (47 € par mois) ajoute les alertes d'opportunités, nos achats et ventes en direct, le Stock Screener avancé et l'intelligence de portefeuille. VIP (149,99 € par mois) ajoute l'assistant IA personnalisé."],
  ["Mensuel ou annuel ?", "Premium coûte 47 € par mois (environ 1,57 € par jour) ou 399 € par an, soit 33,25 € par mois. VIP coûte 149,99 € par mois ou 999 € par an, soit 83,25 € par mois. Sans engagement : tu résilies en un clic depuis tes paramètres."],
  ["Quels marchés sont couverts ?", "Plus de 8 000 actions (Europe, États-Unis dont tout le Nasdaq, et l’ensemble du MSCI World et du Stoxx Europe 600) et 18 000 ETF, avec un focus sur les moyennes capitalisations en forte croissance."],
  ["Comment fonctionne l'assistant IA ?", "Il lit uniquement ton portefeuille et les règles de la méthode, et t'explique ta situation : concentration, secteurs, réserve, objectifs. Il ne dit jamais « achète » ou « vends »."],
  ["Mes données sont-elles privées ?", "Oui. Ton portefeuille n'est visible que par toi. Les données ne sont ni revendues ni partagées."],
];

function ArtAdd() {
  return (
    <svg viewBox="0 0 300 180" aria-hidden="true"><g fill="none" stroke="#fff" strokeWidth="2"><path d="M30 90H270M150 20V160" strokeDasharray="3 6" opacity=".6" /><g transform="rotate(-6 150 93)"><rect x="100" y="38" width="100" height="110" rx="12" /><path d="M118 70h50M118 88h62M118 106h40" /></g><circle cx="198" cy="128" r="16" fill="#ececec" stroke="#161616" /><path d="M191 128h14M198 121v14" stroke="#161616" /></g></svg>
  );
}
function ArtFunnel() {
  return (
    <svg viewBox="0 0 300 180" aria-hidden="true"><g fill="none" stroke="#fff" strokeWidth="2"><path d="M30 90H270" strokeDasharray="3 6" opacity=".6" /><circle cx="150" cy="90" r="70" strokeDasharray="2 6" /><circle cx="150" cy="90" r="48" /><circle cx="150" cy="90" r="26" /><circle cx="150" cy="90" r="8" fill="#ececec" stroke="none" /><text x="150" y="30" fill="#fff" stroke="none" fontSize="10" textAnchor="middle">MARCHÉ</text><text x="150" y="52" fill="#fff" stroke="none" fontSize="9" textAnchor="middle">NICHE</text></g></svg>
  );
}
function ArtTarget() {
  return (
    <svg viewBox="0 0 300 180" aria-hidden="true"><g fill="none" stroke="#161616" strokeWidth="2"><path d="M30 90H270" strokeDasharray="3 6" opacity=".6" /><path d="M60 140 L100 118 L130 126 L170 92 L200 100 L240 52" /><path d="M60 52H250" strokeDasharray="6 6" /><text x="62" y="46" fill="#161616" stroke="none" fontSize="10">OBJECTIF</text><circle cx="240" cy="52" r="14" fill="#fff" stroke="none" /><path d="M233 52l5 5 9-10" /></g></svg>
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
        <div className="lh-feat">
          <div className="lh-f big"><div className="ic">{ico(IC.bell)}</div><h3>Nos alertes d&apos;achat, en <span style={{ whiteSpace: "nowrap" }}>avant-première</span></h3><p>Accède chaque jour aux actions que nous identifions grâce à notre méthode. Découvre nos opportunités en avant-première et suis nos investissements en temps réel.</p></div>
          {FEATURES.map(([ic, t, d, vip]) => <div className="lh-f" key={t}><div className="ic">{ico(ic)}</div><h3>{t}</h3><p>{d}</p>{vip && <span className="lh-vip">VIP</span>}</div>)}
        </div>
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
          <div className="lh-pc"><div className="art a1"><ArtAdd /></div><h3>Ajoute ton portefeuille</h3><p>Saisis tes actions en quelques secondes. Le P&amp;L, la répartition et ta réserve se calculent tout seuls.</p></div>
          <div className="lh-pc"><div className="art a2"><ArtFunnel /></div><h3>Reçois les pépites</h3><p>On part du marché, on isole la niche qui croît de plus de 15 % par an, puis le pure player qui la domine. Tu reçois le call avec sa thèse.</p></div>
          <div className="lh-pc"><div className="art a3"><ArtTarget /></div><h3>Vise l&apos;objectif</h3><p>Chaque achat a un prix cible. Tu suis sa progression en temps réel.</p></div>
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
                  <div className="who"><i aria-hidden="true">{r.name[0]}</i><span><b>{r.name}</b>{r.plan}</span></div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="lh-rv empty"><div className="st">★★★★★</div><p>Les premiers membres rejoignent MarketKap. Leurs avis s&apos;afficheront ici, publiés avec leur accord.</p><Link className="lh-btn ghost" href="/inscription">Créer mon compte</Link></div>
        )}
      </section>

      <section id="faq" className="lh-w lh-sec lh-faq">
        <h2>Questions <em>fréquentes</em>.</h2>
        <div>{FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
      </section>

      <section className="lh-w">
        <div className="lh-end"><h2>Investis avec une <em>méthode</em>.</h2><p>Crée ton compte gratuit dès aujourd&apos;hui.</p><Link className="lh-btn lime" href="/inscription">Commencer gratuitement →</Link></div>
      </section>
      <StickyCta />
    </div>
  );
}
