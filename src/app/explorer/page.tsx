import Link from "next/link";
import { isPremium, requireMember } from "@/lib/billing";
import { PremiumLock } from "@/components/PremiumLock";
import { PickFeature } from "@/components/PickCard";
import { hasYearPick, topPickOfWeek, yearPick } from "@/lib/toppick";
import { PICK_YEAR } from "@/lib/offers";
import { cache, Suspense } from "react";
import { desc, eq, like, and } from "drizzle-orm";
import { evaluate, screen, STRATEGY, type Pick } from "@/lib/strategy";
import { market } from "@/lib/market";
import { getDb, schema } from "@/db";
import { compact, money, pct, tone } from "@/lib/format";
import { SearchBox } from "@/components/SearchBox";
import { Logo } from "@/components/Logo";
import { Trending } from "@/components/Trending";
import { indexQuotes, lightQuotes, type LightQuote } from "@/lib/market/catalog";
import { POPULAR, THEMES } from "@/lib/discover";

function QCard({ q }: { q: LightQuote }) {
  return (
    <Link href={`/actions/${encodeURIComponent(q.symbol)}`} className="qcard">
      <Logo symbol={q.symbol} name={q.name} src={q.logo} size={40} />
      <span className="q-n"><b>{q.name}</b><small>{q.symbol.split(".")[0]}</small></span>
      <span className="q-p"><b>{money(q.price, q.currency)}</b><small className={tone(q.changePct)}>{q.changePct >= 0 ? "▲" : "▼"} {pct(Math.abs(q.changePct), 2, false)}</small></span>
    </Link>
  );
}

export const metadata = { title: "Découvrir" };
type P = { searchParams: Promise<{ secteur?: string; tout?: string; theme?: string }> };

const WEEK = 7 * 86400e3;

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

export default async function Explorer({ searchParams }: P) {
  const premium = isPremium(await requireMember());
  const { secteur, tout, theme } = await searchParams;
  const universe = [...new Set([...POPULAR, ...THEMES.flatMap((t) => t.symbols)])];
  const [idx, lq] = await Promise.all([
    indexQuotes().catch(() => []),
    lightQuotes(universe).catch(() => [] as LightQuote[]),
  ]);
  const lOf = new Map(lq.map((q) => [q.symbol, q]));
  const th = THEMES.find((t) => t.key === theme);

  return (
    <div className="wrap disc">
      {idx.length > 0 && (
        <div className="idx" aria-label="Indices">
          {idx.map((i) => <span key={i.name}><b>{i.name}</b> {i.currency ? money(i.price, i.currency).replace(/,\d+/, "") : i.price.toLocaleString("fr-FR", { maximumFractionDigits: 0 })} <em className={tone(i.changePct)}>{pct(i.changePct, 2)}</em></span>)}
        </div>
      )}
      <div className="disc-hd">
        <h1>Découvrir</h1>
        <SearchBox id="search-explorer" placeholder="Rechercher parmi 6 000 actions" />
      </div>

      {th && (
        <section className="block">
          <div className="phd"><h2>Thème : {th.name}</h2><Link href="/explorer">Fermer</Link></div>
          <div className="qgrid">{th.symbols.map((s) => lOf.get(s)).filter((q): q is LightQuote => !!q).map((q) => <QCard key={q.symbol} q={q} />)}</div>
        </section>
      )}

      <Suspense fallback={<section className="block picks"><p className="mute">Chargement de nos picks…</p></section>}><Picks premium={premium} /></Suspense>

      <Suspense fallback={<section className="block"><div className="phd"><h2>Nos top picks</h2></div><p className="mute">Analyse des comptes en cours…</p></section>}><TopPicks premium={premium} /></Suspense>

      {lq.length > 0 && (
        <section className="block">
          <div className="phd"><h2>Tendances du jour</h2></div>
          <Trending items={lq} />
        </section>
      )}

      <section className="block">
        <div className="phd"><h2>Thèmes d&apos;investissement</h2></div>
        <nav className="chips">{THEMES.map((t) => <Link key={t.key} href={`/explorer?theme=${t.key}`} aria-current={theme === t.key ? "page" : undefined}>{t.name}</Link>)}</nav>
      </section>

      {lq.length > 0 && (
        <section className="block">
          <div className="phd"><h2>Les plus suivies</h2></div>
          <div className="qgrid">{POPULAR.map((s) => lOf.get(s)).filter((q): q is LightQuote => !!q).map((q) => <QCard key={q.symbol} q={q} />)}</div>
        </section>
      )}

      <Suspense fallback={<section className="block"><div className="phd" id="univers"><h2>Toutes les entreprises analysées</h2></div><p className="mute">Analyse des comptes en cours…</p></section>}><Univers secteur={secteur} tout={tout} /></Suspense>
    </div>
  );
}

/** En haut de Découvrir : notre #1 stock pick de l'année, puis le stock pick de la semaine. Floutés (sans données) pour les comptes gratuits. */
async function Picks({ premium }: { premium: boolean }) {
  const title = `Notre #1 stock pick for ${PICK_YEAR}`;
  const [year, week, exists] = premium
    ? await Promise.all([yearPick(), topPickOfWeek(), Promise.resolve(true)])
    : [null, null, await hasYearPick()];
  return (
    <section className="block picks">
      {premium && !year || !premium && !exists
        ? <div className="pf big soon"><span className="pf-k">{title}</span><b>Dévoilé très bientôt.</b><p className="mute">Notre plus forte conviction pour {PICK_YEAR}, avec sa thèse complète et son objectif de cours.</p></div>
        : <PickFeature big kicker={title} pick={year} locked={!premium} />}
      <PickFeature kicker="Le stock pick de la semaine" pick={week} locked={!premium} />
    </section>
  );
}

const screenOnce = cache(() => screen().catch(() => [] as Pick[]));

async function TopPicks({ premium }: { premium: boolean }) {
  const db = await getDb();
  const [all, calls] = await Promise.all([
    screenOnce(),
    db.select().from(schema.calls).where(and(eq(schema.calls.status, "open"), like(schema.calls.symbol, "%.%"))).orderBy(desc(schema.calls.createdAt)).catch(() => []),
  ]);
  // Nos sélections : les calls de la semaine ; à défaut, les derniers calls en cours.
  const now = Date.now();
  const recent = calls.filter((c) => now - c.createdAt.getTime() < WEEK);
  // Compte gratuit : aucun call en cours n'est envoyé au navigateur.
  const chosen = premium ? (recent.length ? recent : calls).slice(0, 6) : [];
  const extraSyms = chosen.map((c) => c.symbol).filter((s) => !all.some((p) => p.symbol === s));
  const extra = extraSyms.length ? await Promise.all(extraSyms.map(async (s) => {
    const [[q], pr, f] = await Promise.all([market.quotes([s]).catch(() => []), market.profile(s).catch(() => null), market.financials(s).catch(() => [])]);
    if (!q) return null;
    // Pas de comptes gratuits (Europe) : la carte du call s'affiche quand même, avec le cours.
    return evaluate(q, pr, f) ?? { symbol: q.symbol, name: pr?.name ?? q.name, sector: pr?.sector || "", price: q.price, changePct: q.changePct, currency: q.currency, marketCap: q.marketCap, logo: pr?.logo ?? market.logo(q.symbol), score: 0, passed: [], metrics: { growth: null, margin: null, marginDelta: null, fcfGrowth: null, dilution: null, pfcf: null, fromHigh: 0 } } satisfies Pick;
  })) : [];
  const bySym = new Map([...all, ...extra.filter((x): x is Pick => !!x)].map((p) => [p.symbol, p]));
  const selections = chosen.map((c) => ({ c, p: bySym.get(c.symbol) })).filter((x): x is { c: typeof x.c; p: Pick } => !!x.p);
  const selected = new Set(selections.map((s) => s.p.symbol));
  const rest = all.filter((p) => !selected.has(p.symbol));
  return (
      <section className="block">
      <div className="phd"><h2>Nos top picks</h2><Link href="/stock-picks">Tous nos stock picks</Link></div>
      <div className="hscroll">
        {!premium && <div className="tp tp-lock"><PremiumLock compact title="Le stock pick du jour" text="Une action chaque matin, avec thèse et objectifs." /></div>}
        {selections.map(({ c, p }) => (
          <Link key={c.id} href={`/actions/${encodeURIComponent(p.symbol)}`} className="tp">
            <span className="tp-tag">{now - c.createdAt.getTime() < WEEK ? "Nouveau" : "Call en cours"}</span>
            <span className="tp-h"><Logo symbol={p.symbol} name={p.name} src={p.logo} size={40} /><span><b>{p.name}</b><small>{p.sector}</small></span></span>
            <p>{c.title}</p>
            <span className="tp-f"><span>{money(p.price, p.currency)} <em className={tone(p.price / c.entryPrice - 1)}>{pct(p.price / c.entryPrice - 1)}</em><small> depuis le call</small></span>{c.targetPrice && <small>Objectif {money(c.targetPrice, c.currency)}</small>}</span>
          </Link>
        ))}
        {rest.filter((p) => (p.metrics.growth ?? 0) > 0.15 && p.score >= 65).slice(0, 8).map((p) => (
          <Link key={p.symbol} href={`/actions/${encodeURIComponent(p.symbol)}`} className="tp">
            <span className="tp-tag soft">Pépite de la méthode</span>
            <span className="tp-h"><Logo symbol={p.symbol} name={p.name} src={p.logo} size={40} /><span><b>{p.name}</b><small>{p.sector}</small></span></span>
            <p>CA {pct(p.metrics.growth, 0)} par an sur 3 ans{p.metrics.marginDelta != null && p.metrics.marginDelta > 0 ? ", marges en hausse" : ""}</p>
            <span className="tp-f"><span>{money(p.price, p.currency)} <em className={tone(p.changePct)}>{pct(p.changePct, 2)}</em></span><small>{compact(p.marketCap, p.currency)}</small></span>
          </Link>
        ))}
      </div>
    </section>
  );
}

async function Univers({ secteur, tout }: { secteur?: string; tout?: string }) {
  const all = await screenOnce();
  const sectors = [...new Set(all.map((p) => p.sector))].sort();
  const inSector = all.filter((p) => !secteur || p.sector === secteur);
  const interesting = inSector.filter((p) => p.score >= 50);
  const others = inSector.filter((p) => p.score < 50);
  const qs = (o: Record<string, string | undefined>) => "?" + new URLSearchParams(Object.entries({ secteur, tout, ...o }).filter(([, v]) => v != null && v !== "") as [string, string][]).toString();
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
