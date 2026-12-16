import Link from "next/link";
import { redirect } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { getUser } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { market } from "@/lib/market";
import { money, pct, tone } from "@/lib/format";
import { Icon } from "@/components/Icon";
import { Logo } from "@/components/Logo";

export const metadata = { title: "MarketKap · Les pépites de demain, sélectionnées et expliquées" };

const OFFER: [string, string, string][] = [
  ["megaphone", "Des sélections d'actions argumentées", "Chaque call arrive avec sa thèse en une phrase, son prix d'entrée et son objectif. Vous savez pourquoi on achète, et quand on vendra."],
  ["chart", "Une recherche approfondie", "Dix ans de comptes, marges, cash-flow, dilution, ratios et valorisation, pour plus de 6 000 entreprises européennes et américaines."],
  ["compass", "Des analyses de marché suivies", "Un Explorer qui classe chaque jour les entreprises selon la méthode, et les actualités qui comptent sur vos positions."],
  ["wallet", "Votre portefeuille au même endroit", "Saisissez vos achats et suivez la valeur, les plus-values, les dividendes et le respect des règles d'allocation."],
];

const FUNNEL: [string, string][] = [
  ["Le marché mère", "Un secteur porteur, avec une demande de fond qui ne dépend pas d'une mode."],
  ["La niche", "À l'intérieur, un segment qui grandit de plus de 10 à 20 % par an."],
  ["Le pure player", "L'entreprise la mieux placée : chiffre d'affaires en hausse de plus de 15 % par an, marges qui s'améliorent, cash-flow qui suit, faible dilution."],
];

const TOBO: [string, string][] = [
  ["T", "Thèse cassée"], ["O", "Opportunité meilleure"], ["B", "Besoin de liquidités"], ["O", "Objectif atteint"],
];

const FAQ: [string, string][] = [
  ["À qui s'adresse MarketKap ?", "Aux investisseurs particuliers qui veulent construire un portefeuille d'actions concentré sur des entreprises de croissance, surtout des moyennes capitalisations européennes, avec une méthode claire et un accompagnement humain."],
  ["Qu'est-ce qu'un call ?", "Une action que nous avons étudiée en détail et que nous présentons personnellement : la thèse, le prix d'entrée, l'objectif et l'horizon. Son suivi reste visible dans l'application, gagnant ou perdant."],
  ["D'où viennent les données ?", "Les cours, comptes annuels et actualités proviennent de fournisseurs de données financières professionnels. Les analyses et les calls sont rédigés par l'équipe Scale Investor."],
  ["Est-ce un conseil en investissement ?", "Non. MarketKap fournit de l'information et de la formation pour vous aider à décider. Chaque investisseur reste responsable de ses choix, et investir en Bourse comporte un risque de perte en capital."],
  ["Dois-je ouvrir un compte chez un courtier ?", "Oui, vous gardez votre courtier habituel. Vous reportez vos achats dans MarketKap pour suivre votre portefeuille et vos règles d'allocation."],
];

export default async function Home() {
  if (await getUser()) redirect("/tableau-de-bord");

  // Vrais calls publiés, avec leur performance depuis la publication (pas de chiffres inventés).
  const db = await getDb();
  const calls = await db.select().from(schema.calls).where(eq(schema.calls.status, "open")).orderBy(desc(schema.calls.createdAt)).limit(3).catch(() => []);
  const quotes = calls.length ? await market.quotes([...new Set(calls.map((c) => c.symbol))]).catch(() => []) : [];
  const qOf = Object.fromEntries(quotes.map((q) => [q.symbol, q]));

  return (
    <div className="lp">
      <section className="lp-hero">
        <div className="lp-hero-in">
          <span className="pill acc">Méthode Scale Investor</span>
          <h1>Les pépites de demain, sélectionnées et expliquées.</h1>
          <p className="lead">MarketKap réunit l&apos;expertise humaine et la donnée : des sélections d&apos;actions argumentées, une recherche approfondie sur chaque entreprise et le suivi de votre portefeuille. Investissez avec une méthode.</p>
          <div className="lp-cta">
            <Link className="btn acc lg" href="/inscription">Commencer maintenant</Link>
            <a className="btn ghost lg" href="#methode">Découvrir la méthode</a>
          </div>
          <ul className="lp-proof">
            <li><b>6 000+</b><span>entreprises analysables</span></li>
            <li><b>10 ans</b><span>de comptes par entreprise</span></li>
            <li><b>8 à 10</b><span>lignes, une par secteur</span></li>
          </ul>
        </div>
        <div className="lp-visual" aria-hidden="true">
          <div className="lp-glass c1">
            <span className="mute sm">Call en cours · exemple</span>
            <div className="withlogo" style={{ marginTop: 10 }}><Logo symbol="SYLV" name="Sylvane Robotics" size={40} /><span><b>Sylvane Robotics</b><small className="mute">Automatisation · mid-cap</small></span></div>
            <p className="sm" style={{ margin: "12px 0 0" }}>« Le leader des robots collaboratifs pour les usines de taille moyenne. »</p>
            <div className="lp-bar"><i style={{ width: "62%" }} /></div>
            <span className="sm mute">62 % du chemin vers l&apos;objectif</span>
          </div>
          <div className="lp-glass c2">
            <span className="mute sm">Au crible de la méthode</span>
            <b className="lp-score">85<small>/100</small></b>
            <ul className="lp-checks"><li>CA +25 % / an</li><li>Marges en hausse</li><li>FCF qui suit</li></ul>
          </div>
        </div>
      </section>

      <section id="offre" className="lp-sec">
        <div className="lp-hd"><span className="eyebrow">Ce que vous obtenez</span><h2>Tout pour investir avec conviction, au même endroit.</h2></div>
        <div className="lp-grid4">
          {OFFER.map(([ic, t, d]) => (
            <article className="panel lp-card" key={t}>
              <span className="k-ic lp-ic"><Icon name={ic} /></span>
              <h3>{t}</h3>
              <p className="mute">{d}</p>
            </article>
          ))}
        </div>
      </section>

      <section id="methode" className="lp-sec lp-method" style={{ backgroundImage: "url(/img/landing.webp)" }}>
        <div className="lp-hd"><span className="eyebrow">La méthode</span><h2>Un entonnoir, des règles, et une discipline de vente.</h2></div>
        <div className="lp-funnel">
          {FUNNEL.map(([t, d], i) => (
            <div className="lp-step" key={t}><span className="n">{i + 1}</span><div><h3>{t}</h3><p>{d}</p></div></div>
          ))}
        </div>
        <div className="lp-rules">
          <div className="lp-glass"><h3>Allocation</h3><p>90 % investis sur 8 à 10 lignes, une par secteur. 10 % de réserve pour renforcer après une baisse de 15 à 20 % sur un support.</p></div>
          <div className="lp-glass"><h3>Vente T.O.B.O.</h3><div className="lp-tobo">{TOBO.map(([l, t], i) => <span key={i}><b>{l}</b>{t}</span>)}</div></div>
        </div>
      </section>

      <section id="calls" className="lp-sec">
        <div className="lp-hd"><span className="eyebrow">Nos calls</span><h2>Chaque sélection est publiée, datée et suivie.</h2><p className="mute">Prix d&apos;entrée, objectif et performance depuis la publication : rien n&apos;est effacé.</p></div>
        {calls.length ? (
          <div className="lp-grid3">
            {calls.map((c) => {
              const now = qOf[c.symbol]?.price;
              const perf = now && isFinite(now) ? now / c.entryPrice - 1 : null;
              return (
                <article className="panel lp-call" key={c.id}>
                  <div className="withlogo"><Logo symbol={c.symbol} name={c.name} src={market.logo(c.symbol)} size={40} /><span><b>{c.name}</b><small className="mute">Publié le {c.createdAt.toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}</small></span></div>
                  <p>{c.title}</p>
                  <div className="lp-callf"><span className="mute sm">Entrée {money(c.entryPrice, c.currency)}{c.targetPrice ? ` · objectif ${money(c.targetPrice, c.currency)}` : ""}</span>{perf != null && <b className={tone(perf)}>{pct(perf)}</b>}</div>
                </article>
              );
            })}
          </div>
        ) : <p className="panel mute">Les premiers calls seront publiés ici.</p>}
        <p className="sm mute" style={{ marginTop: 14 }}>Les performances passées ne préjugent pas des performances futures.</p>
      </section>

      <section className="lp-sec">
        <div className="lp-hd"><span className="eyebrow">Comment ça marche</span><h2>Trois étapes pour démarrer.</h2></div>
        <div className="lp-grid3">
          {[["Créez votre compte", "Quelques secondes, avec votre e-mail."], ["Reportez votre portefeuille", "Ajoutez vos actions : la valeur, les plus-values et les règles de la méthode se calculent seules."], ["Suivez nos sélections", "Recevez les calls, explorez les pépites et analysez chaque entreprise avant d'acheter."]].map(([t, d], i) => (
            <div className="panel lp-how" key={t}><span className="n">{i + 1}</span><h3>{t}</h3><p className="mute">{d}</p></div>
          ))}
        </div>
      </section>

      <section id="questions" className="lp-sec lp-faq">
        <div className="lp-hd"><span className="eyebrow">Questions</span><h2>Vos questions, nos réponses.</h2></div>
        <div className="lp-qs">{FAQ.map(([q, a]) => <details className="panel" key={q}><summary>{q}</summary><p className="mute">{a}</p></details>)}</div>
      </section>

      <section className="lp-sec lp-final">
        <h2>Prêt à investir avec une méthode ?</h2>
        <p className="lead">Rejoignez les investisseurs Scale Investor et suivez nos prochaines sélections.</p>
        <Link className="btn acc lg" href="/inscription">Créer mon compte</Link>
      </section>
    </div>
  );
}
