import Link from "next/link";
import { isPremium, requireMember } from "@/lib/billing";
import { cache, Suspense } from "react";
import { screen, STRATEGY, type Pick } from "@/lib/strategy";
import { market } from "@/lib/market";
import { compact, money, pct, tone } from "@/lib/format";
import { SearchBox } from "@/components/SearchBox";
import { Logo } from "@/components/Logo";
import { DiscoverAlerts } from "@/components/DiscoverAlerts";
import { isAdvisor } from "@/lib/roles";
import { Trending } from "@/components/Trending";
import { indexQuotes, lightQuotes, type LightQuote } from "@/lib/market/catalog";
import { POPULAR, THEMES } from "@/lib/discover";

function QCard({ q }: { q: LightQuote }) {
  return (
    <Link href={`/actions/${encodeURIComponent(q.symbol)}`} className="dx-pill">
      <span className="dx-lg"><Logo symbol={q.symbol} name={q.name} src={q.logo} size={34} /></span>
      <span className="dx-n"><b>{q.name}</b><small>{q.symbol.split(".")[0]}</small></span>
      <span className="dx-v">{money(q.price, q.currency)}<small className={tone(q.changePct)}>{pct(q.changePct, 2)}</small></span>
    </Link>
  );
}

export const metadata = { title: "Découvrir" };
type P = { searchParams: Promise<{ secteur?: string; tout?: string; theme?: string; suivies?: string; univers?: string }> };


function PickCard({ p, badge }: { p: Pick; badge?: React.ReactNode }) {
  return (
    <Link href={`/actions/${encodeURIComponent(p.symbol)}`} className="panel pick">
      <div className="phd" style={{ margin: 0, alignItems: "center" }}>
        <span className="withlogo"><Logo symbol={p.symbol} name={p.name} src={p.logo} size={42} /><span><h3>{p.name}</h3><span className="mute sm">{p.symbol} · {p.sector}</span></span></span>
      </div>
      {badge}
      <div className="ratios" style={{ gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 8 }}>
        {[["Croissance CA (3 ans)", pct(p.metrics.growth, 0)], ["Marge op. vs 3 ans", p.metrics.marginDelta == null ? "—" : `${p.metrics.marginDelta >= 0 ? "+" : ""}${(p.metrics.marginDelta * 100).toFixed(1).replace(".", ",")} pts`], ["Croissance FCF", pct(p.metrics.fcfGrowth, 0)], ["Dilution / an", pct(p.metrics.dilution, 1)]].map(([a, b]) => (
          <div key={a} style={{ background: "var(--panel2)" }}><span className="mute sm">{a}</span><b style={{ fontSize: 17 }}>{b}</b></div>
        ))}
      </div>
      <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
        <span><b>{money(p.price, p.currency)}</b> <span className={`sm ${tone(p.changePct)}`}>{pct(p.changePct, 2)}</span></span>
        <span className="mute sm">{compact(p.marketCap, p.currency)} · {pct(p.metrics.fromHigh, 0)} du plus haut</span>
      </div>
    </Link>
  );
}

/** Aperçu d'une entreprise analysée : l'essentiel, le détail est dans la liste complète. */
function MiniPickCard({ p }: { p: Pick }) {
  const delta = p.metrics.marginDelta;
  return (
    <Link href={`/actions/${encodeURIComponent(p.symbol)}`} className="dx-an">
      <span className="dx-an-h"><Logo symbol={p.symbol} name={p.name} src={p.logo} size={44} /><span className="dx-n"><b>{p.name}</b><small>{p.sector}</small></span></span>
      <span className="dx-an-r">Croissance du CA (3 ans)<b>{pct(p.metrics.growth, 0)}</b></span>
      <span className="dx-an-r">Marge op. vs 3 ans<b>{delta == null ? "—" : `${delta >= 0 ? "+" : ""}${(delta * 100).toFixed(1).replace(".", ",")} pts`}</b></span>
    </Link>
  );
}

export default async function Explorer({ searchParams }: P) {
  const me = await requireMember();
  const premium = isPremium(me);
  const { secteur, tout, theme, suivies, univers } = await searchParams;
  const symbols = [...new Set([...POPULAR, ...THEMES.flatMap((t) => t.symbols)])];
  const [idx, lq] = await Promise.all([
    indexQuotes().catch(() => []),
    lightQuotes(symbols).catch(() => [] as LightQuote[]),
  ]);
  const lOf = new Map(lq.map((q) => [q.symbol, q]));
  const th = THEMES.find((t) => t.key === theme);
  const followed = POPULAR.map((s) => lOf.get(s)).filter((q): q is LightQuote => !!q);
  const all = suivies === "tout";

  return (
    <div className="wrap disc dx">
      <header className="dx-hero">
        {idx.length > 0 && (
          <div className="dx-idx" aria-label="Indices">
            {idx.map((i) => <span key={i.name}>{i.name} <b>{i.currency ? money(i.price, i.currency).replace(/,\d+/, "") : i.price.toLocaleString("fr-FR", { maximumFractionDigits: 0 })}</b> <em className={tone(i.changePct)}>{pct(i.changePct, 2)}</em></span>)}
          </div>
        )}
        <h1>Découvre nos alertes, <em className="dx-g">avant tout le monde.</em></h1>
        <div className="dx-find"><SearchBox id="search-explorer" placeholder="Rechercher une action ou un ETF" /></div>
        <div className="dx-alerts"><Suspense fallback={<div className="dx-wait" aria-busy="true" />}><DiscoverAlerts premium={premium} advisor={isAdvisor(me)} /></Suspense></div>
      </header>

      {th && (
        <section className="block">
          <div className="phd"><h2>{th.name}</h2><Link href="/explorer">Fermer</Link></div>
          <div className="dx-grid all">{th.symbols.map((s) => lOf.get(s)).filter((q): q is LightQuote => !!q).map((q) => <QCard key={q.symbol} q={q} />)}</div>
        </section>
      )}

      {lq.length > 0 && <Trending items={lq} />}

      {followed.length > 0 && (
        <section className="block" id="suivies">
          <div className="phd"><h2>Les plus suivies</h2><Link href={all ? "/explorer" : "/explorer?suivies=tout"} scroll={false}>{all ? "Réduire" : "Tout voir →"}</Link></div>
          <div className={`dx-grid${all ? " all" : ""}`}>{(all ? followed : followed.slice(0, 8)).map((q) => <QCard key={q.symbol} q={q} />)}</div>
        </section>
      )}

      <section className="block">
        <div className="phd"><h2>Investis dans <em className="dx-g">un thème</em></h2></div>
        <nav className="dx-themes" aria-label="Thèmes d'investissement">
          {THEMES.map((t) => (
            <Link key={t.key} href={`/explorer?theme=${t.key}`} aria-current={theme === t.key ? "page" : undefined}>
              {t.name}
              <span>{t.symbols.slice(0, 3).map((s) => <i key={s}><Logo symbol={s} src={market.logo(s)} size={24} /></i>)}</span>
            </Link>
          ))}
          <Link className="dk" href="/explorer?univers=tout#univers">Toutes les entreprises<em aria-hidden="true">→</em></Link>
        </nav>
      </section>

      <Suspense fallback={<section className="block"><div className="phd" id="univers"><h2>Les entreprises <em className="dx-g">qu&apos;on a analysées</em></h2></div><p className="mute">Analyse des comptes en cours…</p></section>}><Univers secteur={secteur} tout={tout} full={univers === "tout" || !!secteur || !!tout} /></Suspense>
    </div>
  );
}

const screenOnce = cache(() => screen().catch(() => [] as Pick[]));

async function Univers({ secteur, tout, full }: { secteur?: string; tout?: string; full: boolean }) {
  const all = await screenOnce();
  const sectors = [...new Set(all.map((p) => p.sector))].sort();
  const inSector = all.filter((p) => !secteur || p.sector === secteur);
  const interesting = inSector.filter((p) => p.score >= 50);
  const others = inSector.filter((p) => p.score < 50);
  const qs = (o: Record<string, string | undefined>) => "?" + new URLSearchParams(Object.entries({ univers: "tout", secteur, tout, ...o }).filter(([, v]) => v != null && v !== "") as [string, string][]).toString();
  if (!full) {
    if (!interesting.length) return null;
    return (
      <section className="block">
        <div className="phd" id="univers"><h2>Les entreprises <em className="dx-g">qu&apos;on a analysées</em></h2><Link href="/explorer?univers=tout#univers">Voir les {interesting.length} →</Link></div>
        <div className="dx-ans">{interesting.slice(0, 4).map((p) => <MiniPickCard key={p.symbol} p={p} />)}</div>
      </section>
    );
  }
  return (
    <>
      <section className="block">
        <div className="phd" id="univers"><h2>Toutes les entreprises analysées</h2><span className="mute sm">{interesting.length} entreprise{interesting.length > 1 ? "s" : ""} sur {all.length} analysées</span></div>
        <p className="mute sm" style={{ margin: "-6px 0 16px" }}>Mid-caps américaines de croissance, passées au crible avec leurs comptes officiels (SEC). Les sociétés européennes rejoindront l&apos;analyse avec la source de données complète.</p>
        <nav className="chips" aria-label="Secteur" style={{ marginBottom: 20 }}>
          <Link href={qs({ secteur: "" }) + "#univers"} aria-current={!secteur ? "page" : undefined}>Tous les secteurs</Link>
          {sectors.map((s) => <Link key={s} href={qs({ secteur: s }) + "#univers"} aria-current={secteur === s ? "page" : undefined}>{s}</Link>)}
        </nav>
        {interesting.length ? <div className="cards">{interesting.map((p) => <PickCard key={p.symbol} p={p} />)}</div>
          : <p className="panel mute">Aucune entreprise de ce secteur ne ressort de la méthode aujourd&apos;hui.</p>}
      </section>

      {others.length > 0 && (
        <section className="block">
          <div className="phd"><h2>Le reste de l&apos;univers</h2>{tout ? <Link href={qs({ tout: "" })}>Masquer</Link> : <Link href={qs({ tout: "1" })}>Afficher les {others.length} autres</Link>}</div>
          {tout ? <div className="cards">{others.map((p) => <PickCard key={p.symbol} p={p} />)}</div>
            : <p className="mute">Ces entreprises ne remplissent pas encore assez de critères (croissance, marges, cash-flow, dilution, taille).</p>}
        </section>
      )}
    </>
  );
}
