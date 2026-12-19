import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, inArray } from "drizzle-orm";
import { positionOf, type MyPosition } from "@/lib/stats";
import { cagr, currentRatios, finCharts, ratioHistory } from "@/lib/analysis";
import { convertStatements, line } from "@/lib/market/statements";
import type { AnnualFinancials, Bar, NewsItem, Profile, Quote, Statements } from "@/lib/market/types";
import { compact, money, num, pct, tone } from "@/lib/format";
import { market } from "@/lib/market";
import { isPremium, requireMember } from "@/lib/billing";
import { getDb, schema } from "@/db";
import { PriceChart } from "@/components/PriceChart";
import { FinGrid } from "@/components/FinGrid";
import { Ratios } from "@/components/Ratios";
import { StatementViewTable, RatioHistory } from "@/components/StatementTable";
import { buildView, chartData } from "@/lib/market/view";
import { SectionChart, type ChartSeries } from "@/components/SectionChart";
import { EarningsDialog } from "@/components/EarningsDialog";
import { Dcf } from "@/components/Dcf";
import { AddStockDialog } from "@/components/AddStockDialog";
import { Logo } from "@/components/Logo";
import { freshIds, refreshAnalysis } from "@/lib/picks";
import { after } from "next/server";
import { aiEnabled } from "@/lib/ai";
import { OurAnalysis } from "@/components/OurAnalysis";
import { isAdvisor } from "@/lib/roles";
import { MiniPriceChart } from "@/components/MiniPriceChart";

const TABS = [["analyse", "Notre analyse"], ["recap", "Aperçu"], ["graphique", "Graphique"], ["fondamentaux", "Finances"], ["ratios", "Ratios"], ["valorisation", "Valorisation DCF"], ["actualites", "Actualités"]] as const;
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
  const tab = TABS.find(([k]) => k === onglet)?.[0] ?? "recap";
  const [profile, [quote], fin, user] = await Promise.all([
    market.profile(symbol).catch(() => null),
    market.quotes([symbol]).catch(() => []),
    market.financials(symbol).catch(() => []),
    requireMember(),
  ]);
  if (!profile || !quote) notFound();
  const cur = profile.currency;
  const last = fin.at(-1);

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
  // Analyse jamais rédigée avec la conviction et la recherche web : rédaction en arrière-plan, visible à la visite suivante.
  if (pick && !pick.aiAt && aiEnabled()) after(() => refreshAnalysis(pick.id).catch(() => false));
  const shownTab = tab === "analyse" && !pick ? "recap" : tab;
  const news = tab === "actualites" || shownTab === "recap" ? await market.news(symbol).catch(() => []) : [];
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
            {TABS.filter(([k]) => k !== "analyse" || pick).map(([k, l]) => <Link key={k} className={`btn${k === "analyse" ? " oa-tab" : ""}`} href={`?onglet=${k}`} aria-current={k === shownTab ? "page" : undefined} scroll={false}>{k === "analyse" ? <>✦ {l}</> : l}</Link>)}
          </nav>
          {shownTab === "analyse" && pick && <OurAnalysis pick={pick} quote={quote} profile={profile} fin={fin} advisor={isAdvisor(user)} />}
          {tab === "graphique" && <><div className="panel"><PriceChart bars={await market.history(symbol, 30).catch(() => [])} currency={cur} /></div>{posCard}</>}
          {tab === "fondamentaux" && <FinData symbol={symbol} quarterly={quarterly} currency={cur} view={vue} keep={isPremium(user) ? undefined : quarterly ? 20 : 5} />}
          {tab === "ratios" && <RatiosTab symbol={symbol} quote={quote} currency={cur} keep={isPremium(user) ? undefined : 5} />}
          {tab === "valorisation" && (last
            ? <Dcf symbol={symbol} price={quote.price} currency={cur} fcf0={last.freeCashFlow / last.sharesOut} histGrowth={cagr(fin.map((f) => f.freeCashFlow / f.sharesOut), 5)} />
            : <p className="panel">Données insuffisantes pour une valorisation.</p>)}
          {shownTab === "recap" && <Recap symbol={symbol} quote={quote} profile={profile} fin={fin} news={news} calls={calls} currency={cur} position={posCard} />}
          {tab === "actualites" && (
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
function periodPrices(f: AnnualFinancials[], bars: Bar[], quarterly: boolean) {
  return labelPrices(f.map((x) => x.label ?? String(x.year)), bars, quarterly);
}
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

const VIEWS = [["graphiques", "Graphiques"], ["resultat", "Compte de résultat"], ["bilan", "Bilan"], ["flux", "Flux de trésorerie"]] as const;

/** keep : nombre de périodes visibles pour un compte gratuit (5 ans), comme Stock Analysis ; undefined = tout. */
async function FinData({ symbol, quarterly, currency, view, keep }: { symbol: string; quarterly: boolean; currency: string; view?: string; keep?: number }) {
  const v = VIEWS.find(([k]) => k === view)?.[0] ?? "graphiques";
  const per = quarterly ? "trimestriel" : "annuel";
  const [f, bars, st, ttm] = await Promise.all([
    market.financials(symbol, quarterly ? "quarter" : "annual").catch(() => [] as AnnualFinancials[]),
    v === "graphiques" ? market.history(symbol, 20).catch(() => [] as Bar[]) : ([] as Bar[]),
    market.statements ? market.statements(symbol, quarterly ? "quarter" : "annual").catch(() => null) : null,
    market.statements && v !== "graphiques" && !quarterly ? market.statements(symbol, "ttm").catch(() => null) : null,
  ]);
  const sv = st && v !== "graphiques" ? buildView(v, st, { ttm, step: quarterly ? 4 : 1 }) : null;
  const stCur = st?.currency ?? currency;
  // Cours au jour de clôture réel de chaque période (exercices décalés, ex. 30 juin) quand la source le donne.
  const endBy = new Map(st?.labels.map((l, i) => [l, st.ends?.[i]]) ?? []);
  const fEnds = f.map((x) => endBy.get(x.label ?? String(x.year)));
  const gPrices = fEnds.every((e): e is string => !!e) ? endPrices(fEnds as string[], bars) : periodPrices(f, bars, quarterly);
  const allLabels = v === "graphiques" ? f.map((x) => x.label ?? String(x.year)) : st?.labels ?? [];
  // Graphiques : calculés sur tout l'historique (croissance de la 1re année visible juste), puis coupés aux 5 dernières années.
  const gCut = v === "graphiques" && keep != null && allLabels.length > keep ? allLabels.length - keep : 0;
  const labels = allLabels.slice(gCut);
  const charts = v === "graphiques" && f.length ? finCharts(f, gPrices, quarterly).map((c) => ({ ...c, series: c.series.map((x) => ({ ...x, values: x.values.slice(gCut) })) })) : [];
  const title = VIEWS.find(([k]) => k === v)![1];
  const titleEn = { graphiques: title, resultat: "Income Statement", bilan: "Balance Sheet", flux: "Cash Flow Statement" }[v];
  return (
    <div className="finwhite">
      <div className="fw-top">
        <div>
          <h2>Finances</h2>
          <p>{labels.length ? (v === "graphiques" ? `${quarterly ? "Trimestres" : "Exercices"} ${labels[0]} à ${labels.at(-1)} · montants en ${currency}` : `${sv?.cols[0]?.label === "TTM" ? "12 derniers mois, puis " : ""}${quarterly ? "trimestres" : "exercices"} du plus récent au plus ancien · en millions de ${stCur}, sauf BPA et ratios`) : "Aucune donnée pour cette période."}</p>
        </div>
        <nav className="fw-seg" aria-label="Période">
          <Link href={`?onglet=fondamentaux&periode=annuel&vue=${v}`} scroll={false} aria-current={!quarterly ? "page" : undefined}>Annuel</Link>
          <Link href={`?onglet=fondamentaux&periode=trimestriel&vue=${v}`} scroll={false} aria-current={quarterly ? "page" : undefined}>Trimestriel</Link>
        </nav>
      </div>
      <nav className="fin-views" aria-label="État financier">
        {VIEWS.map(([k, l]) => <Link key={k} href={`?onglet=fondamentaux&periode=${per}&vue=${k}`} scroll={false} aria-current={k === v ? "page" : undefined}>{l}</Link>)}
      </nav>
      {v === "graphiques"
        ? (f.length ? <>{gCut > 0 && <p className="st-lockline">Historique avant {labels[0]} réservé aux membres · <Link href="/abonnement/choix?offre=premium">Passer Premium 🔒</Link></p>}<FinGrid charts={charts} labels={labels} currency={currency} /></> : <p className="fw-empty">États financiers {quarterly ? "trimestriels " : ""}indisponibles pour cette valeur.</p>)
        : sv ? <>{st && <StatementCharts view={v} st={st} ttm={ttm} keep={keep} step={quarterly ? 4 : 1} currency={stCur} />}<StatementViewTable title={titleEn} view={sv} keep={keep} /></> : <p className="fw-empty">États financiers détaillés indisponibles pour cette valeur.</p>}
    </div>
  );
}

/** Graphiques au-dessus du tableau (comme Stock Analysis) : mêmes chiffres que le tableau, du plus ancien au plus récent. */
function StatementCharts({ view, st, ttm, keep, step, currency }: { view: "resultat" | "bilan" | "flux"; st: Statements; ttm: Statements | null; keep?: number; step: number; currency: string }) {
  const { labels, ser } = chartData(view, st, { ttm, keep });
  const ratio = (a: (number | null)[], b: (number | null)[]) => a.map((x, i) => (x != null && b[i] ? x / b[i]! : null));
  const K = "#0a0a0a", G1 = "#525252", G2 = "#8a8a8a", G3 = "#bdbdbd";
  const common = { labels, step, full: keep == null, currency };
  const has = (s: ChartSeries[]) => s.some((x) => x.values.some((v) => v != null && v !== 0));
  const charts: { title: string; unit: "money" | "pct"; kind: "area" | "line" | "bars"; series: ChartSeries[] }[] = [];
  if (view === "resultat") {
    const rev = ser("revenue");
    charts.push({ title: "Revenue & Profits", unit: "money", kind: "area", series: [
      { name: "Revenue", color: K, values: rev },
      { name: "Gross Profit", color: G1, values: ser("grossProfit"), on: false },
      { name: "Operating Income", color: G3, values: ser("operatingIncome"), on: false },
      { name: "Net Income", color: G2, values: ser("netIncome") },
    ] });
    charts.push({ title: "Margins", unit: "pct", kind: "line", series: [
      { name: "Gross Margin", color: K, values: ratio(ser("grossProfit"), rev) },
      { name: "Operating Margin", color: G1, values: ratio(ser("operatingIncome"), rev) },
      { name: "Profit Margin", color: G2, values: ratio(ser("netIncome"), rev) },
    ] });
  } else if (view === "bilan") {
    const cash = ser("cash").map((c, i) => (c == null ? null : c + (ser("shortInvest")[i] ?? 0)));
    const debt = ser("totalDebt");
    charts.push({ title: "Cash & Debt", unit: "money", kind: "bars", series: [
      { name: "Cash & Short-Term Investments", color: K, values: cash },
      { name: "Total Debt", color: G2, values: debt },
      { name: "Net Cash", color: G3, values: cash.map((c, i) => (c != null && debt[i] != null ? c - debt[i]! : null)), on: false },
    ] });
  } else {
    charts.push({ title: "Cash Flow & Capex", unit: "money", kind: "bars", series: [
      { name: "Operating Cash Flow", color: K, values: ser("ocf") },
      { name: "Capex", color: "#dc2626", values: ser("capex").map((v) => (v == null ? null : -Math.abs(v))) },
      { name: "Free Cash Flow", color: G2, values: ser("fcf") },
    ] });
  }
  return <>{charts.filter((c) => has(c.series)).map((c) => <SectionChart key={c.title} title={c.title} unit={c.unit} kind={c.kind} series={c.series} {...common} />)}</>;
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

async function Recap({ symbol, quote, profile, fin, news, calls, currency, position }: {
  symbol: string; quote: Quote; profile: Profile; fin: AnnualFinancials[]; news: NewsItem[]; calls: (typeof schema.calls.$inferSelect)[]; currency: string; position?: React.ReactNode;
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
              <p style={{ margin: "0 0 6px", fontWeight: 500 }}>{c.title}</p>
              <p className="rw-q">{c.thesis}</p>
              <small className="rw-sm">Publié le {c.createdAt.toLocaleDateString("fr-FR")} à {money(c.entryPrice, c.currency)} · objectif {c.targetPrice ? money(c.targetPrice, c.currency) : "—"} · performance <b className={tone(price / c.entryPrice - 1)}>{pct(price / c.entryPrice - 1)}</b></small>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
