import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, inArray } from "drizzle-orm";
import { positionOf, type MyPosition } from "@/lib/stats";
import { cagr, currentRatios, ratioHistory } from "@/lib/analysis";
import { line } from "@/lib/market/statements";
import type { AnnualFinancials, Bar, NewsItem, Profile, Quote, Statements } from "@/lib/market/types";
import { compact, money, num, pct, tone } from "@/lib/format";
import { market } from "@/lib/market";
import { usdRates } from "@/lib/market/rates";
import { labelEnd, periodRates, rateAt, rateAvg, usdBars, usdEarnings, usdQuote, usdStatementsFlat, usdValues, usdView, type UsdRates } from "@/lib/market/usd";
import { isPremium, requireMember } from "@/lib/billing";
import { getDb, schema } from "@/db";
import { Ratios } from "@/components/Ratios";
import { StatementViewTable, RatioHistory } from "@/components/StatementTable";
import { buildView, chartData } from "@/lib/market/view";
import { SectionChart, type ChartSeries } from "@/components/SectionChart";
import { EarningsDialog } from "@/components/EarningsDialog";
import { Forecast } from "@/components/Forecast";
import { finnhubForecast } from "@/lib/market/finnhub";
import { AddStockDialog } from "@/components/AddStockDialog";
import { Logo } from "@/components/Logo";
import { freshIds } from "@/lib/picks";
import { generateReport, getReport, latestBasis, usdTitle, type PickReport } from "@/lib/report";
import { after } from "next/server";
import { OurAnalysis } from "@/components/OurAnalysis";
import { isAdvisor } from "@/lib/roles";
import { MiniPriceChart } from "@/components/MiniPriceChart";

const TABS = [["analyse", "Notre analyse"], ["recap", "Aperçu"], ["fondamentaux", "Finances"], ["forecast", "Forecast"], ["actualites", "Actualités"]] as const;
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
  // Tout ce qui décrit l'entreprise s'affiche en dollars ; `fx` est nul si le taux manque (montants laissés en devise d'origine).
  const fx = await usdRates(quote.currency, 30);
  const uq = usdQuote(quote, fx), cur = uq.currency;

  let portfolios: { id: string; name: string }[] = [];
  let calls: (typeof schema.calls.$inferSelect)[] = [];
  if (user) {
    const db = await getDb();
    [portfolios, calls] = await Promise.all([
      db.select({ id: schema.portfolios.id, name: schema.portfolios.name }).from(schema.portfolios).where(and(eq(schema.portfolios.userId, user.id))),
      db.select().from(schema.calls).where(eq(schema.calls.symbol, symbol)).orderBy(desc(schema.calls.createdAt)),
    ]);
    // Compte gratuit : les 7 stock picks les plus récents (jour et semaine) sont réservés à Premium,
    // y compris l'existence même de l'onglet « Notre analyse » (sinon il trahirait le pick).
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
  const shownTab = tab === "analyse" && !pick ? "recap" : tab;
  // Note de recherche du pick ; jamais rédigée : rédaction en arrière-plan, visible à la visite suivante.
  let report: PickReport | null = null, newResults: string | null = null;
  if (pick && shownTab === "analyse") {
    report = await getReport(pick.id).catch(() => null);
    if (!report && pick.status === "open") after(() => generateReport(pick.id).then(() => {}, () => {}));
    // Conseiller : de nouveaux résultats ont été publiés depuis la rédaction ? On propose de régénérer.
    if (report?.basis && isAdvisor(user)) { const b = await latestBasis(symbol).catch(() => null); if (b && b !== report.basis) newResults = b; }
  }
  const news = tab === "actualites" || shownTab === "recap" ? await market.news(symbol).catch(() => []) : [];
  const sub = [symbol.replace(/\.US$/, ""), profile.exchange, quote.currency !== cur ? `cotée en ${quote.currency}, affichée en ${cur}` : cur, profile.industry || profile.sector].filter(Boolean).join(" · ");

  return (
    <>
      <section>
        <div className="wrap">
          <div className="co-top">
            <Logo symbol={symbol} name={profile.name} src={profile.logo ?? market.logo(symbol)} size={48} />
            <div className="co-id"><h1>{profile.name}</h1><div className="co-sub">{sub}</div></div>
            <div className="co-px">
              {isFinite(quote.price) ? (<>
                <div className="co-p">{money(uq.price, cur)}</div>
                <div className={tone(quote.changePct)}>{quote.changePct >= 0 ? "▲" : "▼"} {pct(Math.abs(quote.changePct), 2, false)} <span className="mute">aujourd&apos;hui</span></div>
              </>) : <span className="mute">Cours momentanément indisponible</span>}
              {portfolios.length > 0 && <div style={{ marginTop: 10 }}><AddStockDialog portfolios={portfolios} symbol={symbol} name={profile.name} currency={profile.currency} defaultPrice={isFinite(quote.price) ? +quote.price.toFixed(2) : undefined} label="+ Ajouter au portefeuille" className="co-add" /></div>}
            </div>
          </div>
        </div>
      </section>
      <section className="band" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <nav className="tabs co-tabs" aria-label="Analyse">
            {TABS.filter(([k]) => k !== "analyse" || pick).map(([k, l]) => <Link key={k} className={`btn${k === "analyse" ? " oa-tab" : ""}`} href={`?onglet=${k}`} aria-current={k === shownTab ? "page" : undefined} scroll={false}>{k === "analyse" ? <>✦ {l}</> : l}</Link>)}
          </nav>
          {shownTab === "analyse" && pick && <OurAnalysis pick={pick} quote={quote} fx={fx} finFx={await reportRates(symbol, fx)} profile={profile} fin={fin} advisor={isAdvisor(user)} report={report} newResults={newResults} />}
          {tab === "fondamentaux" && (finView === "ratios"
            ? <><FinNav view="ratios" per={quarterly ? "trimestriel" : "annuel"} /><RatiosTab symbol={symbol} quote={quote} fx={fx} keep={isPremium(user) ? undefined : 5} /></>
            : <FinData symbol={symbol} quarterly={quarterly} fx={fx} keep={isPremium(user) ? undefined : quarterly ? 20 : 5} />)}
          {tab === "forecast" && <ForecastTab symbol={symbol} name={profile.name} price={uq.price} currency={cur} fx={fx} />}
          {shownTab === "recap" && <Recap symbol={symbol} quote={quote} fx={fx} profile={profile} fin={fin} news={news} calls={calls} position={posCard} />}
          {tab === "actualites" && (
            <div className="grid2">
              <div className="rw-card">
                <h3>Actualités</h3>
                <NewsList items={news} />
              </div>
              <div className="rw-card" style={{ alignSelf: "start" }}>
                <h3>Projets et catalyseurs</h3>
                {calls.length ? calls.map((c) => <div key={c.id} style={{ marginBottom: 12 }}><b>{usdTitle(c, fx?.now)}</b><p className="mute sm" style={{ margin: "4px 0 0" }}>{c.thesis}</p></div>)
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
async function ForecastTab({ symbol, name, price, currency, fx }: { symbol: string; name: string; price: number; currency: string; fx: UsdRates | null }) {
  const [fc, bars0] = await Promise.all([finnhubForecast(symbol).catch(() => null), market.history(symbol, 2).catch(() => [])]);
  const bars = usdBars(bars0, fx), k = fx?.now ?? 1;
  let target = fc?.target ? { ...fc.target, source: "Finnhub" } : null;
  if (!target && market.keyStats) {
    const ks = await market.keyStats(symbol).catch(() => null);
    if (ks?.targetPrice) target = { mean: ks.targetPrice * k, median: null, low: null, high: null, updated: null, source: "fournisseur" };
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

// Sous-onglets de Finances (Hugo, 20/12) : les trois états sur une seule page, puis les ratios.
const VIEWS = [["etats", "États financiers"], ["ratios", "Ratios"]] as const;
const STATEMENTS = [["resultat", "Income Statement"], ["bilan", "Balance Sheet"], ["flux", "Cash Flow Statement"]] as const;

function FinNav({ view, per }: { view: (typeof VIEWS)[number][0]; per: string }) {
  return (
    <nav className="fin-views" aria-label="Finances">
      {VIEWS.map(([k, l]) => <Link key={k} href={`?onglet=fondamentaux&periode=${per}&vue=${k}`} scroll={false} aria-current={k === view ? "page" : undefined}>{l}</Link>)}
    </nav>
  );
}

/** keep : nombre de périodes visibles pour un compte gratuit (5 ans), comme Stock Analysis ; undefined = tout. */
async function FinData({ symbol, quarterly, fx: quoteFx, keep }: { symbol: string; quarterly: boolean; fx: UsdRates | null; keep?: number }) {
  const per = quarterly ? "trimestriel" : "annuel";
  const [st, ttm] = await Promise.all([
    market.statements ? market.statements(symbol, quarterly ? "quarter" : "annual").catch(() => null) : null,
    market.statements && !quarterly ? market.statements(symbol, "ttm").catch(() => null) : null,
  ]);
  const fx = st?.currency ? await usdRates(st.currency, 30) : quoteFx;
  const from = st?.currency ?? quoteFx?.from ?? "", stCur = fx ? "USD" : from;
  // Croissances et marges calculées sur les comptes publiés, puis montants convertis.
  const views = st ? STATEMENTS.map(([v, title]) => ({ v, title, sv: usdView(buildView(v, st, { ttm, step: quarterly ? 4 : 1 }), fx, quarterly ? 3 : 12, v === "bilan") })) : [];
  const labels = st?.labels ?? [];
  const first = views[0]?.sv;
  return (
    <>
      <FinNav view="etats" per={per} />
      <div className="finwhite">
        <div className="fw-top">
          <div>
            <h2>États financiers</h2>
            <p>{labels.length ? (`Compte de résultat, bilan et flux de trésorerie · ${first?.cols[0]?.label === "TTM" ? "12 derniers mois, puis " : ""}${quarterly ? "trimestres" : "exercices"} du plus récent au plus ancien · en millions de ${stCur}, sauf BPA et ratios${fx && from !== "USD" ? `. Comptes publiés en ${from}, convertis au taux de change moyen de chaque période (taux de clôture pour le bilan) ; croissances et marges calculées en ${from}` : ""}`) : "Aucune donnée pour cette période."}</p>
          </div>
          <nav className="fw-seg" aria-label="Période">
            <Link href={`?onglet=fondamentaux&periode=annuel&vue=etats`} scroll={false} aria-current={!quarterly ? "page" : undefined}>Annuel</Link>
            <Link href={`?onglet=fondamentaux&periode=trimestriel&vue=etats`} scroll={false} aria-current={quarterly ? "page" : undefined}>Trimestriel</Link>
          </nav>
        </div>
        {st && views.length ? views.map(({ v, title, sv }) => (
          <div key={v} className="fin-part">
            <StatementCharts view={v} st={st} ttm={ttm} keep={keep} step={quarterly ? 4 : 1} currency={stCur} fx={fx} />
            <StatementViewTable title={title} view={sv} keep={keep} />
          </div>
        )) : <p className="fw-empty">États financiers détaillés indisponibles pour cette valeur.</p>}
      </div>
    </>
  );
}

function StatementCharts({ view, st, ttm, keep, step, currency, fx }: { view: "resultat" | "bilan" | "flux"; st: Statements; ttm: Statements | null; keep?: number; step: number; currency: string; fx: UsdRates | null }) {
  const { labels, ends, ser } = chartData(view, st, { ttm, keep });
  const ratio = (a: (number | null)[], b: (number | null)[]) => a.map((x, i) => (x != null && b[i] ? x / b[i]! : null));
  // Barres emboîtées, du plus clair (le total) au bleu électrique (ce qui reste à la fin).
  const K = "#CBD3FF", G1 = "#A3B0FF", G2 = "#0E2EFF", G3 = "#6B7DFF";
  const common = { labels, step, full: keep == null, currency };
  const has = (s: ChartSeries[]) => s.some((x) => x.values.some((v) => v != null && v !== 0));
  const charts: { title: string; unit: "money" | "pct"; nested?: boolean; series: ChartSeries[] }[] = [];
  if (view === "resultat") {
    const rev = ser("revenue");
    charts.push({ title: "Revenue & Profits", unit: "money", nested: true, series: [
      { name: "Revenue", color: K, values: rev },
      { name: "Gross Profit", color: G1, values: ser("grossProfit"), on: false },
      { name: "Operating Income", color: G3, values: ser("operatingIncome"), on: false },
      { name: "Net Income", color: G2, values: ser("netIncome") },
    ] });
    charts.push({ title: "Margins", unit: "pct", nested: true, series: [
      { name: "Gross Margin", color: K, values: ratio(ser("grossProfit"), rev) },
      { name: "Operating Margin", color: G3, values: ratio(ser("operatingIncome"), rev) },
      { name: "Profit Margin", color: G2, values: ratio(ser("netIncome"), rev) },
    ] });
  } else if (view === "bilan") {
    const cash = ser("cash").map((c, i) => (c == null ? null : c + (ser("shortInvest")[i] ?? 0)));
    const debt = ser("totalDebt");
    charts.push({ title: "Cash & Debt", unit: "money", series: [
      { name: "Cash & Short-Term Investments", color: G2, values: cash },
      { name: "Total Debt", color: K, values: debt },
      { name: "Net Cash", color: G3, values: cash.map((c, i) => (c != null && debt[i] != null ? c - debt[i]! : null)), on: false },
    ] });
  } else {
    charts.push({ title: "Cash Flow & Capex", unit: "money", nested: true, series: [
      { name: "Operating Cash Flow", color: K, values: ser("ocf") },
      { name: "Capex", color: "#dc2626", values: ser("capex").map((v) => (v == null ? null : -Math.abs(v))) },
      { name: "Free Cash Flow", color: G2, values: ser("fcf") },
    ] });
  }
  const rates = fx && fx.from !== "USD" ? periodRates(ends, labels, fx, step === 4 ? 3 : 12, view === "bilan") : null;
  if (rates) for (const c of charts) if (c.unit === "money") c.series = c.series.map((s) => ({ ...s, values: usdValues(s.values, rates) }));
  return <>{charts.filter((c) => has(c.series)).map((c) => <SectionChart key={c.title} title={c.title} unit={c.unit} nested={c.nested} series={c.series} {...common} />)}</>;
}

/** Taux en dollars de la devise des comptes (Shell publie en dollars, cote en livres). null si le taux est introuvable. */
async function reportRates(symbol: string, quoteFx: UsdRates | null) {
  const st = market.statements ? await market.statements(symbol, "annual").catch(() => null) : null;
  return st?.currency ? usdRates(st.currency, 30) : quoteFx;
}

async function RatiosTab({ symbol, quote, fx, keep }: { symbol: string; quote: Quote; fx: UsdRates | null; keep?: number }) {
  const S = (p: "annual" | "quarter" | "ttm") => (market.statements ? market.statements(symbol, p).catch(() => null) : Promise.resolve(null));
  const [st, q, ttm, bars, ks] = await Promise.all([
    S("annual"), S("quarter"), S("ttm"),
    market.history(symbol, 30).catch(() => [] as Bar[]),
    market.keyStats ? market.keyStats(symbol).catch(() => null) : null,
  ]);
  const from = [st, q, ttm].find((x) => x?.currency)?.currency ?? quote.currency;
  const rep = from === quote.currency ? fx : await usdRates(from, 30);
  // Sans taux de change : ratios affichés seulement si les comptes et le cours sont dans la même devise.
  const same = from === quote.currency, usd = !!rep && !!fx;
  if (!usd && !same) return <p className="panel">Ratios indisponibles pour cette valeur.</p>;
  const cur = usd ? "USD" : quote.currency;
  const flat = (x: Statements | null) => (usd ? usdStatementsFlat(x, rep) : x);
  // Aujourd'hui : cours et comptes au même taux du jour, les ratios sont donc ceux de la devise d'origine.
  const groups = currentRatios({ ttm: flat(ttm), q: flat(q), annual: flat(st), quote: usd ? usdQuote(quote, fx) : quote, forwardPE: ks?.forwardPE, peg: ks?.peg });
  // Exercices passés : ratios calculés dans la devise des comptes (cours ramené dans cette devise au taux de la clôture), puis montants en dollars.
  const ends = st ? st.ends ?? st.labels.map(labelEnd) : [];
  const prices = endPrices(ends, bars).map((p, i) => {
    if (p == null || same) return p;
    const a = rateAt(fx!, ends[i]), b = rateAt(rep!, ends[i]);
    return a && b ? (p * a) / b : null;
  });
  const hist = (st ? ratioHistory(st, prices) : []).map((t) => (usd ? { ...t, rows: t.rows.map((r) => (r.kind === "money" ? { ...r, values: usdValues(r.values, periodRates(ends, st!.labels, rep, 12, !r.flow)) } : r)) } : t));
  if (!groups.length && !hist.length) return <p className="panel">Ratios indisponibles pour cette valeur.</p>;
  return (
    <div className="finwhite">
      <div className="fw-top"><div><h2>Ratios</h2><p>Aujourd&apos;hui (12 derniers mois et cours actuel), puis exercice par exercice (cours du jour de clôture de l&apos;exercice).{usd && (from !== "USD" || quote.currency !== "USD") ? ` Montants en dollars : taux du jour pour aujourd'hui, taux de l'époque pour les exercices passés. Le change ne modifie pas les ratios.` : ""}</p></div></div>
      {groups.length > 0 && <Ratios groups={groups} currency={cur} />}
      {hist.length > 0 && <div className="st-list"><RatioHistory tables={hist} labels={st!.labels} currency={cur} keep={keep} /></div>}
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

async function Recap({ symbol, quote: native, fx, profile, fin, news, calls, position }: {
  symbol: string; quote: Quote; fx: UsdRates | null; profile: Profile; fin: AnnualFinancials[]; news: NewsItem[]; calls: (typeof schema.calls.$inferSelect)[]; position?: React.ReactNode;
}) {
  const quote = usdQuote(native, fx), currency = quote.currency;
  const [bars0, qs, ks, ttmSt] = await Promise.all([
    market.history(symbol, 10).catch(() => [] as Bar[]),
    market.financials(symbol, "quarter").catch(() => [] as AnnualFinancials[]),
    market.keyStats ? market.keyStats(symbol).catch(() => null) : null,
    market.statements ? market.statements(symbol, "ttm").catch(() => null) : null,
  ]);
  const bars = usdBars(bars0, fx);
  // Devise des comptes. Taux introuvable : montants et PER affichés « — » plutôt que faux.
  const from = ttmSt?.currency ?? native.currency;
  const rep = from === native.currency ? fx : await usdRates(from, 30);
  const rate = fx && rep ? rep.now : from === native.currency ? 1 : NaN;
  const tt = (k: string) => { const v = ttmSt && ttmSt.labels[0] === "12 m" ? line(ttmSt, k)[0] ?? null : null; return v == null || /^shares/.test(k) ? v : v * rate; };
  const ttmOk = qs.length >= 4;
  const sum = (k: keyof AnnualFinancials, from = 4, to = 0) => qs.slice(qs.length - from, qs.length - to || undefined).reduce((t, x) => t + (x[k] as number), 0);
  const last = fin.at(-1), prev = fin.at(-2);
  const T = (k: keyof AnnualFinancials) => (ttmOk ? sum(k) * rate : last ? (last[k] as number) * rate : null);
  const P = (k: keyof AnnualFinancials) => (qs.length >= 8 ? sum(k, 8, 4) * rate : prev ? (prev[k] as number) * rate : null);
  const g = (a: number | null, b: number | null) => (a != null && b != null && b > 0 ? a / b - 1 : null);
  // 12 derniers mois : mêmes chiffres que l'onglet Ratios (somme des trimestres ou série glissante de Yahoo).
  const rev = tt("revenue") ?? T("revenue"), ni = tt("netIncome") ?? T("netIncome"), eps = tt("epsDiluted") ?? tt("epsBasic") ?? (tt("netIncome") != null && (tt("sharesDiluted") ?? tt("sharesOut")) ? tt("netIncome")! / (tt("sharesDiluted") ?? tt("sharesOut"))! : null) ?? (ttmOk ? sum("eps") * rate : last ? last.eps * rate : null);
  // Montants montrés au taux moyen des 12 mois, comme dans Finances ; PER et croissances calculés à taux unique.
  const end = ttmSt?.ends?.[0] ?? (ttmOk ? qs.at(-1)!.end ?? labelEnd(qs.at(-1)!.label ?? "") : last ? last.end ?? labelEnd(String(last.year)) : null);
  const shown = (v: number | null) => (v == null || !fx || !rep || !end ? v : (v / rate) * (rateAvg(rep, end, 12) ?? NaN));
  const revG = g(rev, P("revenue")), niG = g(ni, P("netIncome"));
  const price = quote.price, ok = Number.isFinite(price) && price > 0;
  const mc = Number.isFinite(quote.marketCap) && quote.marketCap > 0 ? quote.marketCap : null;
  const pe = eps && eps > 0 && ok ? price / eps : null;
  const epsG = cagr(fin.map((f) => f.eps), Math.min(5, fin.length - 1));
  const peg = ks?.peg ?? (pe && epsG && epsG > 0 ? pe / (epsG * 100) : null);
  const tgt = ks?.targetPrice != null ? ks.targetPrice * (fx?.now ?? 1) : null, up = tgt && ok ? tgt / price - 1 : null;
  const earnings = usdEarnings(ks?.earnings ?? [], rep);
  const next = earnings.find((e) => e.epsAct == null);
  const x = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? "—" : num(v, 1));
  const per = ttmOk || tt("revenue") != null ? " (12 m)" : last ? ` (${last.year})` : "";
  const G = ({ v }: { v: number | null }) => (v == null ? null : <small className={tone(v)}> {pct(v, 0)}</small>);

  const stats: [string, React.ReactNode][] = [
    ["Capitalisation", compact(mc, currency)],
    [`Revenus${per}`, <>{compact(shown(rev), currency)}<G v={revG} /></>],
    [`Résultat net${per}`, <>{compact(shown(ni), currency)}<G v={niG} /></>],
    [`BPA${per}`, eps == null ? "—" : money(shown(eps), currency)],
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

  return (
    <div className="ov">
      <div className="ov-1">
        <div className="rw-card ov-chart"><MiniPriceChart bars={bars} currency={currency} /></div>
        <div className="rw-card ov-stats">
          {stats.map(([k, v]) => <div key={k} className="ks"><span>{k}</span><b>{v}</b></div>)}
          <div className="ks"><span>Résultats (earnings)</span><b><EarningsDialog symbol={symbol} earnings={earnings} currency={currency}>{nextLabel} ›</EarningsDialog></b></div>
        </div>
      </div>
      {position}
      <div className="ov-2">
        <div className="rw-card">
          <div className="rw-hd"><h3>Dernières actualités</h3><Link href="?onglet=actualites" scroll={false}>Tout voir</Link></div>
          <NewsList items={news} max={5} />
        </div>
        <div className="rw-card rw-prof">
          <h3>Profil</h3>
          {desc && <p>{desc}</p>}
          <dl>
            {facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
            {profile.website && <div><dt>Site</dt><dd><a href={profile.website} target="_blank" rel="noreferrer">{profile.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")} ↗</a></dd></div>}
          </dl>
        </div>
      </div>
      {calls.length > 0 && (
        <div className="rw-card">
          <div className="rw-hd"><h3>Notre stock pick</h3><Link href="?onglet=analyse" scroll={false}>Lire notre analyse</Link></div>
          {calls.slice(0, 1).map((c) => (
            <div key={c.id}>
              <p style={{ margin: "0 0 6px", fontWeight: 500 }}>{usdTitle(c, fx?.now)}</p>
              <p className="rw-q">{c.thesis}</p>
              <small className="rw-sm">Publié le {c.createdAt.toLocaleDateString("fr-FR")} à {money(c.entryPrice * (fx?.now ?? 1), currency)} · objectif {c.targetPrice ? money(c.targetPrice * (fx?.now ?? 1), currency) : "—"} · performance <b className={tone(native.price / c.entryPrice - 1)}>{pct(native.price / c.entryPrice - 1)}</b></small>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
