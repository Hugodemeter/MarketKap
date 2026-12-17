import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, inArray } from "drizzle-orm";
import { positionOf, type MyPosition } from "@/lib/stats";
import { cagr, finCharts, ratios } from "@/lib/analysis";
import type { AnnualFinancials, Bar, NewsItem, Profile, Quote } from "@/lib/market/types";
import { compact, money, num, pct, tone } from "@/lib/format";
import { market } from "@/lib/market";
import { isPremium, requireMember } from "@/lib/billing";
import { getDb, schema } from "@/db";
import { PriceChart } from "@/components/PriceChart";
import { FinGrid } from "@/components/FinGrid";
import { Ratios } from "@/components/Ratios";
import { Dcf } from "@/components/Dcf";
import { AddStockDialog } from "@/components/AddStockDialog";
import { Logo } from "@/components/Logo";
import { freshIds } from "@/lib/picks";
import { OurAnalysis } from "@/components/OurAnalysis";
import { isAdvisor } from "@/lib/roles";
import { MiniPriceChart } from "@/components/MiniPriceChart";

const TABS = [["analyse", "Notre analyse"], ["recap", "Récap"], ["graphique", "Graphique"], ["fondamentaux", "Données financières"], ["ratios", "Ratios"], ["valorisation", "Valorisation DCF"], ["actualites", "Actualités et projets"]] as const;
type P = { params: Promise<{ symbol: string }>; searchParams: Promise<{ onglet?: string; periode?: string }> };

// Rédaction par l'IA : laisser jusqu'à 5 minutes.
export const maxDuration = 300;

export async function generateMetadata({ params }: P) {
  const { symbol } = await params;
  return { title: decodeURIComponent(symbol).toUpperCase() };
}

export default async function StockPage({ params, searchParams }: P) {
  const symbol = decodeURIComponent((await params).symbol).toUpperCase();
  const { onglet, periode } = await searchParams;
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
  const pe = last && last.eps > 0 ? quote.price / last.eps : null;
  const dy = last ? last.dividendsPaid / last.sharesOut / quote.price : null;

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
  const news = tab === "actualites" || tab === "recap" ? await market.news(symbol).catch(() => []) : [];

  return (
    <>
      <section>
        <div className="wrap">
          <div className="co-hd">
            <div>
              <div className="row" style={{ alignItems: "center", gap: 12 }}>
                <Logo symbol={symbol} name={profile.name} src={profile.logo ?? market.logo(symbol)} size={52} />
                {profile.sector && <span className="tag">{profile.sector}</span>}
                <span className="tag">{profile.exchange}</span>
              </div>
              <h1 style={{ marginTop: 10 }}>{profile.name} <span className="mute" style={{ fontSize: ".5em" }}>{symbol}</span></h1>
            </div>
            <div style={{ textAlign: "right" }}>
              {isFinite(quote.price) ? (<>
                <div className="big">{money(quote.price, cur)}</div>
                <span className={tone(quote.changePct)}>{money(quote.change, cur)} ({pct(quote.changePct, 2)}) aujourd&apos;hui</span>
              </>) : <span className="mute">Cours momentanément indisponible</span>}
              {portfolios.length > 0 && <div style={{ marginTop: 12 }}><AddStockDialog portfolios={portfolios} symbol={symbol} name={profile.name} defaultPrice={isFinite(quote.price) ? +quote.price.toFixed(2) : undefined} label="+ Ajouter au portefeuille" /></div>}
            </div>
          </div>
          <div className="ratios" style={{ marginTop: 22 }}>
            {[["Capitalisation", compact(quote.marketCap, cur)], ["PER", num(pe, 1)], ["Rendement", dy == null ? "—" : pct(dy, 2, false)], ["Plus bas / haut 52 sem.", `${num(quote.yearLow, 2)} – ${num(quote.yearHigh, 2)}`], ["Croissance CA 5 ans", pct(cagr(fin.map((f) => f.revenue), 5))]].filter(([, b]) => b && b !== "—" && !b.includes("NaN")).map(([a, b]) => (
              <div key={a}><span className="mute sm">{a}</span><b>{b}</b></div>
            ))}
          </div>
        </div>
      </section>
      <section className="band" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <nav className="tabs" aria-label="Analyse">
            {TABS.filter(([k]) => k !== "analyse" || pick).map(([k, l]) => <Link key={k} className={`btn${k === "analyse" ? " oa-tab" : ""}`} href={`?onglet=${k}`} aria-current={k === shownTab ? "page" : undefined} scroll={false}>{k === "analyse" ? <>✦ {l}</> : l}</Link>)}
          </nav>
          {shownTab === "analyse" && pick && <OurAnalysis pick={pick} quote={quote} profile={profile} fin={fin} advisor={isAdvisor(user)} />}
          {tab === "graphique" && <><div className="panel"><PriceChart bars={await market.history(symbol, 10).catch(() => [])} currency={cur} /></div>{posCard}</>}
          {tab === "fondamentaux" && <FinData symbol={symbol} quarterly={quarterly} currency={cur} />}
          {tab === "ratios" && (fin.length ? <Ratios groups={ratios(fin, quote)} currency={cur} /> : <p className="panel">Ratios indisponibles pour cette valeur.</p>)}
          {tab === "valorisation" && (last
            ? <Dcf symbol={symbol} price={quote.price} currency={cur} fcf0={last.freeCashFlow / last.sharesOut} histGrowth={cagr(fin.map((f) => f.freeCashFlow / f.sharesOut), 5)} />
            : <p className="panel">Données insuffisantes pour une valorisation.</p>)}
          {shownTab === "recap" && <Recap symbol={symbol} quote={quote} profile={profile} fin={fin} news={news} calls={calls} currency={cur} position={posCard} />}
          {tab === "actualites" && (
            <div className="grid2">
              <div className="panel">
                <h2>Actualités</h2>
                <div className="news">
                  {news.map((n, i) => (
                    <article key={i}>
                      <span className="mute sm">{new Date(n.date + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}{n.source ? ` · ${n.source}` : ""}</span>
                      <h3 style={{ marginTop: 4 }}>{n.url ? <a href={n.url} target="_blank" rel="noreferrer">{n.title}</a> : n.title}</h3>
                      {n.summary && <p>{n.summary.length > 280 ? n.summary.slice(0, 280) + "…" : n.summary}</p>}
                    </article>
                  ))}
                  {!news.length && <p className="mute">Aucune actualité récente.</p>}
                </div>
              </div>
              <div className="panel" style={{ alignSelf: "start" }}>
                <h2>Projets et catalyseurs</h2>
                {calls.length ? calls.map((c) => <div key={c.id} style={{ marginBottom: 12 }}><b>{c.title}</b><p className="mute sm" style={{ margin: "4px 0 0" }}>{c.thesis}</p></div>)
                  : <p className="mute">Les projets suivis (lancements, investissements, acquisitions) ressortent dans les actualités ci-contre. Nos analyses détaillées apparaissent ici quand l&apos;action fait l&apos;objet d&apos;un call.</p>}
              </div>
            </div>
          )}
        </div>
      </section>
    </>
  );
}

/** Cours de clôture à la fin de chaque période (dernier cours connu à cette date). */
function periodPrices(f: AnnualFinancials[], bars: Bar[], quarterly: boolean) {
  return f.map((x) => {
    const q = quarterly ? Number(/T(\d)/.exec(x.label ?? "")?.[1]) : 4;
    const end = `${x.year}-${String((q || 4) * 3).padStart(2, "0")}-31`;
    let p: number | null = null;
    for (const b of bars) { if (b.time <= end) p = b.close; else break; }
    return bars.length && bars[0].time <= end ? p : null;
  });
}

async function FinData({ symbol, quarterly, currency }: { symbol: string; quarterly: boolean; currency: string }) {
  const [f, bars] = await Promise.all([
    market.financials(symbol, quarterly ? "quarter" : "annual").catch(() => [] as AnnualFinancials[]),
    market.history(symbol, 10).catch(() => [] as Bar[]),
  ]);
  const labels = f.map((x) => x.label ?? String(x.year));
  return (
    <div className="finwhite">
      <div className="fw-top">
        <div>
          <h2>Données financières</h2>
          <p>{f.length ? `${quarterly ? "Trimestres" : "Exercices"} ${labels[0]} à ${labels.at(-1)} · montants en ${currency}` : "Aucune donnée pour cette période."}</p>
        </div>
        <nav className="fw-seg" aria-label="Période">
          <Link href="?onglet=fondamentaux&periode=annuel" scroll={false} aria-current={!quarterly ? "page" : undefined}>Annuel</Link>
          <Link href="?onglet=fondamentaux&periode=trimestriel" scroll={false} aria-current={quarterly ? "page" : undefined}>Trimestriel</Link>
        </nav>
      </div>
      {f.length ? <FinGrid charts={finCharts(f, periodPrices(f, bars, quarterly), quarterly)} labels={labels} currency={currency} /> : <p className="fw-empty">États financiers {quarterly ? "trimestriels " : ""}indisponibles pour cette valeur.</p>}
    </div>
  );
}

type Row = [string, string, string?];
function KV({ title, rows }: { title: string; rows: Row[] }) {
  rows = rows.filter(([, v]) => v && v !== "—" && !v.includes("NaN"));
  if (!rows.length) return <div className="kv"><h3>{title}</h3><p className="fw-empty">Données disponibles avec la source de données complète (EODHD).</p></div>;
  return (
    <div className="kv">
      <h3>{title}</h3>
      <dl>{rows.map(([k, v, t]) => <div key={k}><dt>{k}</dt><dd className={t}>{v}</dd></div>)}</dl>
    </div>
  );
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
  const [bars, qs] = await Promise.all([
    market.history(symbol, 10).catch(() => [] as Bar[]),
    market.financials(symbol, "quarter").catch(() => [] as AnnualFinancials[]),
  ]);
  const ttmOk = qs.length >= 4;
  const sum = (k: keyof AnnualFinancials, from = 4, to = 0) => qs.slice(qs.length - from, qs.length - to || undefined).reduce((t, x) => t + (x[k] as number), 0);
  const last = fin.at(-1), prev = fin.at(-2);
  const T = (k: keyof AnnualFinancials) => (ttmOk ? sum(k) : last ? (last[k] as number) : null);
  const rev = T("revenue"), ni = T("netIncome"), fcf = T("freeCashFlow"), op = T("operatingIncome"), gp = T("grossProfit"), div = T("dividendsPaid");
  const revPrev = qs.length >= 8 ? sum("revenue", 8, 4) : prev?.revenue ?? null;
  const bal = (ttmOk ? qs.at(-1) : last) ?? null;
  const price = quote.price, ok = Number.isFinite(price) && price > 0;
  const shares = ok && quote.marketCap ? quote.marketCap / price : bal?.sharesOut ?? null;
  const eps = ttmOk ? sum("eps") : last?.eps ?? null;
  const mc = quote.marketCap || null;
  const ev = mc && bal ? mc + (bal.totalDebt || 0) - (bal.cash || 0) : null;
  const r = (a: number | null | undefined, b: number | null | undefined) => (a != null && b != null && b > 0 && Number.isFinite(a) ? a / b : null);
  const x = (v: number | null) => (v == null ? "—" : `${num(v, 1)}x`);
  const vol = bars.slice(-63), avgVol = vol.length ? vol.reduce((t, b) => t + b.volume, 0) / vol.length : null;
  const y1 = bars.length > 252 ? bars.at(-1)!.close / bars.at(-253)!.close - 1 : null;
  const dps = r(div, shares);
  const per = ttmOk ? "12 derniers mois" : `exercice ${last?.year ?? ""}`;

  const valo: Row[] = [
    ["Capitalisation", compact(mc, currency)],
    ["Valeur d'entreprise", compact(ev, currency)],
    ["PER", x(eps && eps > 0 && ok ? price / eps : null)],
    ["Cours / ventes", x(r(mc, rev))],
    ["Cours / FCF", x(fcf && fcf > 0 ? r(mc, fcf) : null)],
    ["VE / résultat opérationnel", x(op && op > 0 ? r(ev, op) : null)],
    ["Cours / fonds propres", x(r(mc, bal?.totalEquity))],
  ];
  const results: Row[] = [
    ["Chiffre d'affaires", compact(rev, currency)],
    ["Croissance du CA", pct(rev != null && revPrev ? rev / revPrev - 1 : null), tone(rev != null && revPrev ? rev / revPrev - 1 : null)],
    ["Résultat net", compact(ni, currency)],
    ["BPA", eps == null ? "—" : money(eps, currency)],
    ["Free cash flow", compact(fcf, currency)],
    ["Marge brute", pct(r(gp, rev), 1, false)],
    ["Marge opérationnelle", pct(r(op, rev), 1, false)],
    ["Marge nette", pct(r(ni, rev), 1, false)],
  ];
  const action: Row[] = [
    ["Plus bas / haut 52 sem.", Number.isFinite(quote.yearLow) && quote.yearHigh ? `${num(quote.yearLow, 2)} – ${num(quote.yearHigh, 2)}` : "—"],
    ["Variation sur 1 an", pct(y1), tone(y1)],
    ["Volume moyen (3 mois)", avgVol ? compact(avgVol) : "—"],
    ["Actions en circulation", compact(shares)],
    ["Dividende par action", dps ? money(dps, currency) : "—"],
    ["Rendement", dps && ok ? pct(dps / price, 2, false) : "—"],
    ["Rentabilité des fonds propres", pct(last ? r(last.netIncome, last.totalEquity) : null, 1, false)],
    ["Dette nette", compact(bal ? (bal.totalDebt || 0) - (bal.cash || 0) : null, currency)],
  ];

  return (
    <div className="finwhite recapw">
      <div className="rw-top">
        <div className="rw-card rw-chart"><h3>Cours</h3><MiniPriceChart bars={bars} currency={currency} /></div>
        <div className="rw-card"><KV title="Valorisation" rows={valo} /></div>
      </div>
      {position}
      <div className="rw-3">
        <div className="rw-card"><KV title={`Résultats · ${per}`} rows={results} /></div>
        <div className="rw-card"><KV title="L'action" rows={action} /></div>
        <div className="rw-card rw-prof">
          <h3>Profil</h3>
          <p>{profile.description ? (profile.description.length > 520 ? profile.description.slice(0, 520).replace(/\s+\S*$/, "") + "…" : profile.description) : "Description indisponible."}</p>
          <dl>
            {([["Secteur", profile.sector], ["Industrie", profile.industry], ["Pays", profile.country], ["Place", profile.exchange]] as const).filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
            {profile.website && <div><dt>Site</dt><dd><a href={profile.website} target="_blank" rel="noreferrer">{profile.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}</a></dd></div>}
          </dl>
        </div>
      </div>
      <div className={calls.length ? "rw-2" : ""}>
        <div className="rw-card">
          <div className="rw-hd"><h3>Dernières actualités</h3><Link href="?onglet=actualites" scroll={false}>Tout voir</Link></div>
          {news.length ? (
            <ul className="rw-news">
              {news.slice(0, 6).map((n, i) => (
                <li key={i}>
                  {n.url ? <a href={n.url} target="_blank" rel="noreferrer">{n.title}</a> : <span>{n.title}</span>}
                  <small>{n.source ? `${n.source} · ` : ""}{new Date(n.date + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" })}</small>
                </li>
              ))}
            </ul>
          ) : <p className="fw-empty">Aucune actualité récente.</p>}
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
    </div>
  );
}
