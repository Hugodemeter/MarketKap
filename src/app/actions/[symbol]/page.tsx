import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, inArray } from "drizzle-orm";
import { positionOf, type MyPosition } from "@/lib/stats";
import { cagr, currentRatios, ratioHistory } from "@/lib/analysis";
import { convertStatements, line } from "@/lib/market/statements";
import type { AnnualFinancials, Bar, NewsItem, Profile, Quote, Statements } from "@/lib/market/types";
import { compact, money, num, pct, tone } from "@/lib/format";
import { market } from "@/lib/market";
import { isPremium, requireMember } from "@/lib/billing";
import { getDb, schema } from "@/db";
import { Ratios } from "@/components/Ratios";
import { StatementViewTable, RatioHistory } from "@/components/StatementTable";
import { buildView } from "@/lib/market/view";
import { FinGrid } from "@/components/FinGrid";
import { buildTiles, priceSeries } from "@/lib/market/tiles";
import { EarningsDialog } from "@/components/EarningsDialog";
import { Forecast } from "@/components/Forecast";
import { finnhubForecast } from "@/lib/market/finnhub";
import { AddStockDialog } from "@/components/AddStockDialog";
import { Logo } from "@/components/Logo";
import { freshIds } from "@/lib/picks";
import { getReport, latestBasis, type PickReport } from "@/lib/report";
import { PickAim } from "@/components/PickAim";
import { PickEditor } from "@/components/PickEditor";
import { isAdvisor } from "@/lib/roles";
import { MiniPriceChart } from "@/components/MiniPriceChart";

const TABS = [["recap", "Aperçu"], ["fondamentaux", "Finances"], ["forecast", "Forecast"], ["actualites", "Actualités"]] as const;
type P = { params: Promise<{ symbol: string }>; searchParams: Promise<{ onglet?: string; periode?: string; vue?: string }> };

// Rédaction par l'IA : laisser jusqu'à 5 minutes.
export const maxDuration = 300;

export async function generateMetadata({ params }: P) {
  const { symbol } = await params;
  return { title: decodeURIComponent(symbol).toUpperCase() };
}

export default async function StockPage({ params, searchParams }: P) {
  const symbol = decodeURIComponent((await params).symbol).toUpperCase();
  const { onglet, periode, vue } = await searchParams;
  const quarterly = periode === "trimestriel";
  // « valorisation » (ancien onglet DCF, remplacé par Forecast le 20/12) : anciens liens dirigés vers Forecast.
  // « graphique » (onglet retiré le 20/12) retombe sur l'Aperçu par défaut. « ratios » est devenu un sous-onglet de Finances (Hugo, 20/12).
  const tab = TABS.find(([k]) => k === (onglet === "valorisation" ? "forecast" : onglet === "ratios" ? "fondamentaux" : onglet))?.[0] ?? "recap";
  const finView = onglet === "ratios" ? "ratios" : vue;
  const [profile, [quote], fin, user] = await Promise.all([
    market.profile(symbol).catch(() => null),
    market.quotes([symbol]).catch(() => []),
    market.financials(symbol).catch(() => []),
    requireMember(),
  ]);
  if (!profile || !quote) notFound();
  const cur = profile.currency;

  let portfolios: { id: string; name: string }[] = [];
  let calls: (typeof schema.calls.$inferSelect)[] = [];
  if (user) {
    const db = await getDb();
    [portfolios, calls] = await Promise.all([
      db.select({ id: schema.portfolios.id, name: schema.portfolios.name }).from(schema.portfolios).where(and(eq(schema.portfolios.userId, user.id))),
      db.select().from(schema.calls).where(eq(schema.calls.symbol, symbol)).orderBy(desc(schema.calls.createdAt)),
    ]);
    // Compte gratuit : les 7 stock picks les plus récents (jour et semaine) sont réservés à Premium,
    // y compris l'existence même de la carte « Ce qu'on vise » (sinon elle trahirait le pick).
    if (!isPremium(user)) { const f = await freshIds(); calls = calls.filter((c) => !f.has(c.id)); }
  }
  // Position du client sur cette valeur (affichée sous le graphique).
  let mine: MyPosition | null = null;
  if (user && portfolios.length) {
    const db = await getDb();
    const txs = await db.select().from(schema.transactions).where(inArray(schema.transactions.portfolioId, portfolios.map((p) => p.id)));
    if (txs.some((t) => t.symbol === symbol)) mine = await positionOf(txs, symbol, quote).catch(() => null);
  }
  const posCard = mine && <MyPositionCard p={mine} />;
  const pick = calls[0] ?? null;
  // Conseiller seulement : modification du pick, ouverte depuis « Ce qu'on vise ». Les anciens liens ?onglet=analyse mènent à l'Aperçu.
  const editing = onglet === "modifier" && !!pick && isAdvisor(user);
  const shownTab = editing ? null : tab;
  let report: PickReport | null = null, newResults: string | null = null;
  if (editing) {
    report = await getReport(pick.id).catch(() => null);
    // De nouveaux résultats ont été publiés depuis la rédaction ? On propose de régénérer.
    if (report?.basis) { const b = await latestBasis(symbol).catch(() => null); if (b && b !== report.basis) newResults = b; }
  }
  const news = shownTab === "actualites" || shownTab === "recap" ? await market.news(symbol).catch(() => []) : [];
  const sub = [symbol.replace(/\.US$/, ""), profile.exchange, cur, profile.industry || profile.sector].filter(Boolean).join(" · ");

  return (
    <>
      <section>
        <div className="wrap">
          <div className="co-top">
            <Logo symbol={symbol} name={profile.name} src={profile.logo ?? market.logo(symbol)} size={48} />
            <div className="co-id"><h1>{profile.name}</h1><div className="co-sub">{sub}</div></div>
            <div className="co-px">
              {isFinite(quote.price) ? (<>
                <div className="co-p">{money(quote.price, cur)}</div>
                <div className={tone(quote.changePct)}>{quote.changePct >= 0 ? "▲" : "▼"} {pct(Math.abs(quote.changePct), 2, false)} <span className="mute">aujourd&apos;hui</span></div>
              </>) : <span className="mute">Cours momentanément indisponible</span>}
              {portfolios.length > 0 && <div style={{ marginTop: 10 }}><AddStockDialog portfolios={portfolios} symbol={symbol} name={profile.name} defaultPrice={isFinite(quote.price) ? +quote.price.toFixed(2) : undefined} label="+ Ajouter au portefeuille" className="co-add" /></div>}
            </div>
          </div>
        </div>
      </section>
      <section className="band" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <nav className="tabs co-tabs" aria-label="Analyse">
            {TABS.map(([k, l]) => <Link key={k} className="btn" href={`?onglet=${k}`} aria-current={k === shownTab ? "page" : undefined} scroll={false}>{l}</Link>)}
          </nav>
          {editing && <PickEditor pick={pick} report={report} newResults={newResults} />}
          {shownTab === "fondamentaux" && (finView === "ratios"
            ? <><FinNav view="ratios" per={quarterly ? "trimestriel" : "annuel"} /><RatiosTab symbol={symbol} quote={quote} currency={cur} keep={isPremium(user) ? undefined : 5} /></>
            : finView !== "etats" ? <FinCharts symbol={symbol} quote={quote} quarterly={quarterly} currency={cur} keep={isPremium(user) ? undefined : quarterly ? 20 : 5} />
            : <FinData symbol={symbol} quarterly={quarterly} currency={cur} keep={isPremium(user) ? undefined : quarterly ? 20 : 5} />)}
          {shownTab === "forecast" && <ForecastTab symbol={symbol} name={profile.name} price={quote.price} currency={cur} />}
          {shownTab === "recap" && <Recap symbol={symbol} quote={quote} profile={profile} fin={fin} news={news} currency={cur} position={posCard} aim={pick && <PickAim pick={pick} price={quote.price} edit={isAdvisor(user)} />} />}
          {shownTab === "actualites" && (
            <div className="grid2">
              <div className="rw-card">
                <h3>Actualités</h3>
                <NewsList items={news} />
              </div>
              <div className="rw-card" style={{ alignSelf: "start" }}>
                <h3>Projets et catalyseurs</h3>
                {calls.length ? calls.map((c) => <div key={c.id} style={{ marginBottom: 12 }}><b>{c.title}</b><p className="mute sm" style={{ margin: "4px 0 0" }}>{c.thesis}</p></div>)
                  : <p className="mute sm">Les projets suivis (lancements, investissements, acquisitions) ressortent dans les actualités ci-contre. Nos analyses détaillées apparaissent ici quand l&apos;action fait l&apos;objet d&apos;un stock pick.</p>}
              </div>
            </div>
          )}
        </div>
      </section>
    </>
  );
}

/** Onglet Forecast : recommandations, résultats et objectifs tels que publiés (Finnhub ; objectif moyen d'une source payante si branchée). */
async function ForecastTab({ symbol, name, price, currency }: { symbol: string; name: string; price: number; currency: string }) {
  const [fc, bars] = await Promise.all([finnhubForecast(symbol).catch(() => null), market.history(symbol, 2).catch(() => [])]);
  let target = fc?.target ? { ...fc.target, source: "Finnhub" } : null;
  if (!target && market.keyStats) {
    const ks = await market.keyStats(symbol).catch(() => null);
    if (ks?.targetPrice) target = { mean: ks.targetPrice, median: null, low: null, high: null, updated: null, source: "fournisseur" };
  }
  return <Forecast symbol={symbol} name={name} price={price} currency={currency} bars={bars} fc={fc} target={target} />;
}

/** « il y a 16 min », « il y a 3 h », sinon la date. */
function ago(n: NewsItem) {
  const t = n.time || Date.parse(n.date + "T12:00:00");
  const m = (Date.now() - t) / 60000;
  if (n.time && m >= 0 && m < 60) return `il y a ${Math.max(1, Math.round(m))} min`;
  if (n.time && m >= 0 && m < 24 * 60) return `il y a ${Math.round(m / 60)} h`;
  return new Date(t).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
}

function NewsList({ items, max = 12 }: { items: NewsItem[]; max?: number }) {
  if (!items.length) return <p className="fw-empty">Aucune actualité récente.</p>;
  return (
    <div className="nwl">
      {items.slice(0, max).map((n, i) => {
        const body = (<>
          <div><p>{n.title}</p><small>{n.source ? `${n.source} · ` : ""}{ago(n)}{n.url ? " ↗" : ""}</small></div>
          {n.image && <img src={n.image} alt="" loading="lazy" />}
        </>);
        return n.url ? <a key={i} className="nw" href={n.url} target="_blank" rel="noreferrer">{body}</a> : <div key={i} className="nw">{body}</div>;
      })}
    </div>
  );
}

/** Cours de clôture à la fin de chaque période (dernier cours connu à cette date). */
function labelPrices(labels: string[], bars: Bar[], quarterly: boolean) {
  return labels.map((l) => {
    const year = Number(/\d{4}/.exec(l)?.[0]);
    const q = quarterly ? Number(/T(\d)/.exec(l)?.[1]) : 4;
    const end = `${year}-${String((q || 4) * 3).padStart(2, "0")}-31`;
    let p: number | null = null;
    for (const b of bars) { if (b.time <= end) p = b.close; else break; }
    return bars.length && bars[0].time <= end ? p : null;
  });
}

// Sous-onglets de Finances (Hugo, 23/12) : tous les chiffres en petits graphiques, puis les états et les ratios en tableaux.
const VIEWS = [["graphiques", "Graphiques"], ["etats", "États financiers"], ["ratios", "Ratios"]] as const;
const STATEMENTS = [["resultat", "Income Statement"], ["bilan", "Balance Sheet"], ["flux", "Cash Flow Statement"]] as const;

function FinNav({ view, per }: { view: (typeof VIEWS)[number][0]; per: string }) {
  return (
    <nav className="fin-views" aria-label="Finances">
      {VIEWS.map(([k, l]) => <Link key={k} href={`?onglet=fondamentaux&periode=${per}&vue=${k}`} scroll={false} aria-current={k === view ? "page" : undefined}>{l}</Link>)}
    </nav>
  );
}

/** keep : nombre de périodes visibles pour un compte gratuit (5 ans), comme Stock Analysis ; undefined = tout. */
async function FinData({ symbol, quarterly, currency, keep }: { symbol: string; quarterly: boolean; currency: string; keep?: number }) {
  const per = quarterly ? "trimestriel" : "annuel";
  const [st, ttm] = await Promise.all([
    market.statements ? market.statements(symbol, quarterly ? "quarter" : "annual").catch(() => null) : null,
    market.statements && !quarterly ? market.statements(symbol, "ttm").catch(() => null) : null,
  ]);
  const views = st ? STATEMENTS.map(([v, title]) => ({ v, title, sv: buildView(v, st, { ttm, step: quarterly ? 4 : 1 }) })) : [];
  const stCur = st?.currency ?? currency;
  const labels = st?.labels ?? [];
  const first = views[0]?.sv;
  return (
    <>
      <FinNav view="etats" per={per} />
      <div className="finwhite">
        <div className="fw-top">
          <div>
            <h2>États financiers</h2>
            <p>{labels.length ? (`Compte de résultat, bilan et flux de trésorerie · ${first?.cols[0]?.label === "TTM" ? "12 derniers mois, puis " : ""}${quarterly ? "trimestres" : "exercices"} du plus récent au plus ancien · en millions de ${stCur}, sauf BPA et ratios`) : "Aucune donnée pour cette période."}</p>
          </div>
          <nav className="fw-seg" aria-label="Période">
            <Link href={`?onglet=fondamentaux&periode=annuel&vue=etats`} scroll={false} aria-current={!quarterly ? "page" : undefined}>Annuel</Link>
            <Link href={`?onglet=fondamentaux&periode=trimestriel&vue=etats`} scroll={false} aria-current={quarterly ? "page" : undefined}>Trimestriel</Link>
          </nav>
        </div>
        {st && views.length ? views.map(({ v, title, sv }) => (
          <div key={v} className="fin-part">
            <StatementViewTable title={title} view={sv} keep={keep} />
          </div>
        )) : <p className="fw-empty">États financiers détaillés indisponibles pour cette valeur.</p>}
      </div>
    </>
  );
}

/** Tous les chiffres et ratios en petits graphiques, une case par indicateur. */
async function FinCharts({ symbol, quote, quarterly, currency, keep }: { symbol: string; quote: Quote; quarterly: boolean; currency: string; keep?: number }) {
  const S = (p: "annual" | "quarter" | "ttm") => (market.statements ? market.statements(symbol, p).catch(() => null) : Promise.resolve(null));
  const [annual, q, ttm, bars, ks] = await Promise.all([S("annual"), S("quarter"), S("ttm"), market.history(symbol, 30).catch(() => [] as Bar[]), market.keyStats ? market.keyStats(symbol).catch(() => null) : null]);
  const { rate } = await reportRate([annual, q, ttm], currency);
  const { labels, groups } = buildTiles({
    annual, q, ttm, quarterly, currency, keep, price: quote.price, forwardPE: ks?.forwardPE, peg: ks?.peg,
    conv: rate ? { annual: convertStatements(annual, rate, currency), q: convertStatements(q, rate, currency), ttm: convertStatements(ttm, rate, currency) } : null,
    pricesAt: (st) => (st.ends ? endPrices(st.ends, bars) : labelPrices(st.labels, bars, st === q)),
  });
  const years = keep == null ? undefined : 5;
  const prices = priceSeries(years ? bars.filter((b) => b.time >= `${new Date().getFullYear() - years}${new Date().toISOString().slice(4, 10)}`) : bars);
  return (
    <>
      <FinNav view="graphiques" per={quarterly ? "trimestriel" : "annuel"} />
      {groups.length || prices.length > 1
        ? <FinGrid key={quarterly ? "q" : "a"} groups={groups} labels={labels} prices={prices} currency={currency} step={quarterly ? 4 : 1} full={keep == null} />
        : <p className="fw-empty">Chiffres indisponibles pour cette valeur.</p>}
    </>
  );
}

/**
 * Taux pour passer les comptes dans la devise de cotation (Shell publie en dollars, cote en livres).
 * rate = null si le taux est introuvable : on n'affiche alors pas de ratio plutôt qu'un ratio faux.
 */
async function reportRate(sts: (Statements | null)[], currency: string): Promise<{ rate: number | null; from: string | null }> {
  const from = sts.find((x) => x?.currency)?.currency ?? null;
  if (!from || from === currency) return { rate: 1, from };
  const x = await market.fx(from, currency).catch(() => NaN);
  return { rate: Number.isFinite(x) && x > 0 ? x : null, from };
}

async function RatiosTab({ symbol, quote, currency, keep }: { symbol: string; quote: Quote; currency: string; keep?: number }) {
  const S = (p: "annual" | "quarter" | "ttm") => (market.statements ? market.statements(symbol, p).catch(() => null) : Promise.resolve(null));
  const [st0, q0, ttm0, bars, ks] = await Promise.all([
    S("annual"), S("quarter"), S("ttm"),
    market.history(symbol, 30).catch(() => [] as Bar[]),
    market.keyStats ? market.keyStats(symbol).catch(() => null) : null,
  ]);
  const { rate, from } = await reportRate([st0, q0, ttm0], currency);
  const [st, q, ttm] = [st0, q0, ttm0].map((x) => (rate ? convertStatements(x, rate, currency) : null));
  const groups = currentRatios({ ttm, q, annual: st, quote, forwardPE: ks?.forwardPE, peg: ks?.peg });
  const hist = st ? ratioHistory(st, st.ends ? endPrices(st.ends, bars) : labelPrices(st.labels, bars, false)) : [];
  if (!groups.length && !hist.length) return <p className="panel">Ratios indisponibles pour cette valeur.</p>;
  return (
    <div className="finwhite">
      <div className="fw-top"><div><h2>Ratios</h2><p>Aujourd&apos;hui (12 derniers mois et cours actuel), puis exercice par exercice (cours du jour de clôture de l&apos;exercice).{rate !== 1 && from ? ` Comptes publiés en ${from}, convertis en ${currency} au cours du jour pour être comparés au cours de bourse.` : ""}</p></div></div>
      {groups.length > 0 && <Ratios groups={groups} currency={currency} />}
      {hist.length > 0 && <div className="st-list"><RatioHistory tables={hist} labels={st!.labels} currency={currency} keep={keep} /></div>}
    </div>
  );
}

/** Cours de clôture au jour de clôture de chaque période (ou la dernière séance avant). */
function endPrices(ends: string[], bars: Bar[]) {
  return ends.map((end) => {
    let p: number | null = null;
    for (const b of bars) { if (b.time <= end) p = b.close; else break; }
    return bars.length && bars[0].time <= end ? p : null;
  });
}

/** Récap : graphique du cours, chiffres clés (12 derniers mois quand les trimestres existent), profil et actualités. */
function MyPositionCard({ p }: { p: MyPosition }) {
  const c = p.currency;
  const tiles: [string, React.ReactNode, string?][] = [
    ["Valeur actuelle", money(p.value, c)],
    ["Gain du jour", <>{money(p.day, c)} <small>{pct(p.dayPct, 2)}</small></>, tone(p.day)],
    ["P&L total", <>{money(p.gain, c)} <small>{pct(p.gainPct, 2)}</small></>, tone(p.gain)],
    ["% du portefeuille", p.weight == null ? "—" : pct(p.weight, 1, false)],
    ["Nombre de titres", num(p.quantity, Number.isInteger(p.quantity) ? 0 : 4)],
    ["Prix de revient (PRU)", money(p.avgCost, c)],
    ["Coût total", money(p.cost, c)],
  ];
  return (
    <div className="pos-card">
      <div className="pos-hd"><h3>Ma position</h3>{Math.abs(p.realized) > 0.005 && <span className="mute sm">P&amp;L réalisé {money(p.realized, c)}</span>}</div>
      <div className="pos-grid">
        {tiles.map(([k, v, t]) => <div key={k}><span>{k}</span><b className={t}>{v}</b></div>)}
      </div>
    </div>
  );
}

async function Recap({ symbol, quote, profile, fin, news, currency, position, aim }: {
  symbol: string; quote: Quote; profile: Profile; fin: AnnualFinancials[]; news: NewsItem[]; currency: string; position?: React.ReactNode; aim?: React.ReactNode;
}) {
  const [bars, qs, ks, ttmSt] = await Promise.all([
    market.history(symbol, 10).catch(() => [] as Bar[]),
    market.financials(symbol, "quarter").catch(() => [] as AnnualFinancials[]),
    market.keyStats ? market.keyStats(symbol).catch(() => null) : null,
    market.statements ? market.statements(symbol, "ttm").catch(() => null) : null,
  ]);
  const { rate: r0 } = await reportRate([ttmSt], currency);
  const rate = r0 ?? NaN; // taux introuvable : montants et PER affichés « — » plutôt que faux
  const tt = (k: string) => { const v = ttmSt && ttmSt.labels[0] === "12 m" ? line(ttmSt, k)[0] ?? null : null; return v == null || /^shares/.test(k) ? v : v * rate; };
  const ttmOk = qs.length >= 4;
  const sum = (k: keyof AnnualFinancials, from = 4, to = 0) => qs.slice(qs.length - from, qs.length - to || undefined).reduce((t, x) => t + (x[k] as number), 0);
  const last = fin.at(-1), prev = fin.at(-2);
  const T = (k: keyof AnnualFinancials) => (ttmOk ? sum(k) * rate : last ? (last[k] as number) * rate : null);
  const P = (k: keyof AnnualFinancials) => (qs.length >= 8 ? sum(k, 8, 4) * rate : prev ? (prev[k] as number) * rate : null);
  const g = (a: number | null, b: number | null) => (a != null && b != null && b > 0 ? a / b - 1 : null);
  // 12 derniers mois : mêmes chiffres que l'onglet Ratios (somme des trimestres ou série glissante de Yahoo).
  const rev = tt("revenue") ?? T("revenue"), ni = tt("netIncome") ?? T("netIncome"), eps = tt("epsDiluted") ?? tt("epsBasic") ?? (tt("netIncome") != null && (tt("sharesDiluted") ?? tt("sharesOut")) ? tt("netIncome")! / (tt("sharesDiluted") ?? tt("sharesOut"))! : null) ?? (ttmOk ? sum("eps") * rate : last ? last.eps * rate : null);
  const revG = g(rev, P("revenue")), niG = g(ni, P("netIncome"));
  const price = quote.price, ok = Number.isFinite(price) && price > 0;
  const mc = Number.isFinite(quote.marketCap) && quote.marketCap > 0 ? quote.marketCap : null;
  const pe = eps && eps > 0 && ok ? price / eps : null;
  const epsG = cagr(fin.map((f) => f.eps), Math.min(5, fin.length - 1));
  const peg = ks?.peg ?? (pe && epsG && epsG > 0 ? pe / (epsG * 100) : null);
  const tgt = ks?.targetPrice ?? null, up = tgt && ok ? tgt / price - 1 : null;
  const earnings = ks?.earnings ?? [];
  const next = earnings.find((e) => e.epsAct == null);
  const x = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? "—" : num(v, 1));
  const per = ttmOk || tt("revenue") != null ? " (12 m)" : last ? ` (${last.year})` : "";
  const G = ({ v }: { v: number | null }) => (v == null ? null : <small className={tone(v)}> {pct(v, 0)}</small>);

  const stats: [string, React.ReactNode][] = [
    ["Capitalisation", compact(mc, currency)],
    [`Revenus${per}`, <>{compact(rev, currency)}<G v={revG} /></>],
    [`Résultat net${per}`, <>{compact(ni, currency)}<G v={niG} /></>],
    [`BPA${per}`, eps == null ? "—" : money(eps, currency)],
    ["PER", x(pe)],
    ...(ks?.forwardPE != null ? [["PER prévisionnel", x(ks.forwardPE)] as [string, React.ReactNode]] : []),
    ...(ks?.peg != null ? [["PEG", x(ks.peg)] as [string, React.ReactNode]] : []),
    ["Objectif moyen des analystes", tgt ? <>{money(tgt, currency)}{up != null && <small className={tone(up)}> {pct(up, 0)}</small>}</> : "—"],
  ];
  const nextLabel = next?.date ? new Date(next.date + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }) : "Voir";
  const desc = profile.description ? (profile.description.length > 520 ? profile.description.slice(0, 520).replace(/\s+\S*$/, "") + "…" : profile.description) : "";
  const facts = ([
    ["Secteur", profile.sector], ["Industrie", profile.industry], ["Pays", profile.country], ["Siège", ks?.hq], ["Dirigeant", ks?.ceo],
    ["Salariés", ks?.employees ? num(ks.employees, 0) : undefined], ["Introduction en bourse", ks?.ipo ? ks.ipo.slice(0, 4) : undefined], ["Place", profile.exchange],
  ] as [string, string | undefined][]).filter(([, v]) => v);

  // Sans « Ce qu'on vise », le profil remplit la colonne de droite, à côté des actualités.
  const about = (
    <div className="rw-card rw-prof">
      <h3>Profil</h3>
      {desc && <p>{desc}</p>}
      <dl>
        {facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
        {profile.website && <div><dt>Site</dt><dd><a href={profile.website} target="_blank" rel="noreferrer">{profile.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")} ↗</a></dd></div>}
      </dl>
    </div>
  );
  return (
    <div className="ov">
      <div className="ov-1">
        <div className="ov-main">
          <div className="rw-card ov-chart"><MiniPriceChart bars={bars} currency={currency} /></div>
          {position}
          <div className="rw-card ov-news">
            <div className="rw-hd"><h3>Dernières actualités</h3><Link href="?onglet=actualites" scroll={false}>Tout voir</Link></div>
            <NewsList items={news} max={5} />
          </div>
        </div>
        <div className="ov-side">
          {aim}
          <div className="rw-card ov-stats">
            {stats.map(([k, v]) => <div key={k} className="ks"><span>{k}</span><b>{v}</b></div>)}
            <div className="ks"><span>Résultats (earnings)</span><b><EarningsDialog symbol={symbol} earnings={earnings} currency={currency}>{nextLabel} ›</EarningsDialog></b></div>
          </div>
          {!aim && about}
        </div>
      </div>
      {aim && about}
    </div>
  );
}
