import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { cagr, finCharts, ratios } from "@/lib/analysis";
import type { AnnualFinancials, Bar } from "@/lib/market/types";
import { compact, money, num, pct, tone } from "@/lib/format";
import { market } from "@/lib/market";
import { getUser } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { PriceChart } from "@/components/PriceChart";
import { FinGrid } from "@/components/FinGrid";
import { Ratios } from "@/components/Ratios";
import { Dcf } from "@/components/Dcf";
import { AddStockDialog } from "@/components/AddStockDialog";
import { Logo } from "@/components/Logo";
import { evaluate, STRATEGY } from "@/lib/strategy";

const TABS = [["recap", "Récap"], ["graphique", "Graphique"], ["fondamentaux", "Données financières"], ["ratios", "Ratios"], ["valorisation", "Valorisation DCF"], ["actualites", "Actualités et projets"]] as const;
type P = { params: Promise<{ symbol: string }>; searchParams: Promise<{ onglet?: string; periode?: string }> };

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
    getUser(),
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
  }
  const ev = evaluate(quote, profile, fin);
  const m = ev?.metrics;
  const checks: [boolean, string, string][] = m ? [
    [(m.growth ?? 0) > 0.15, "Croissance du chiffre d'affaires", `${pct(m.growth)} par an sur 3 ans (cible : plus de 15 %)`],
    [(m.marginDelta ?? -1) > 0, "Marges", m.marginDelta == null ? "Historique insuffisant" : `Marge opérationnelle de ${pct(m.margin, 1, false)}, ${m.marginDelta >= 0 ? "en hausse" : "en baisse"} de ${num(Math.abs(m.marginDelta * 100), 1)} pts sur 3 ans`],
    [(last?.freeCashFlow ?? 0) > 0 && m.fcfGrowth != null && m.fcfGrowth >= (m.growth ?? 0) * 0.5, "Free cash flow", `${compact(last?.freeCashFlow, cur)} au dernier exercice, ${pct(m.fcfGrowth)} par an sur 3 ans`],
    [m.dilution != null && m.dilution < 0.02, "Dilution", m.dilution == null ? "Historique insuffisant" : `Nombre d'actions ${pct(m.dilution, 1)} par an sur 3 ans`],
    [quote.marketCap >= 1e9 && quote.marketCap <= 20e9, "Taille", `Capitalisation de ${compact(quote.marketCap, cur)} (cible mid-cap : 1 à 20 Md)`],
  ] : [];
  const news = tab === "actualites" ? await market.news(symbol).catch(() => []) : [];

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
            {[["Capitalisation", compact(quote.marketCap, cur)], ["PER", num(pe, 1)], ["Rendement", dy == null ? "—" : pct(dy, 2, false)], ["Plus bas / haut 52 sem.", `${num(quote.yearLow, 2)} – ${num(quote.yearHigh, 2)}`], ["Croissance CA 5 ans", pct(cagr(fin.map((f) => f.revenue), 5))]].map(([a, b]) => (
              <div key={a}><span className="mute sm">{a}</span><b>{b}</b></div>
            ))}
          </div>
        </div>
      </section>
      <section className="band" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <nav className="tabs" aria-label="Analyse">
            {TABS.map(([k, l]) => <Link key={k} className="btn" href={`?onglet=${k}`} aria-current={k === tab ? "page" : undefined} scroll={false}>{l}</Link>)}
          </nav>
          {tab === "graphique" && <div className="panel"><PriceChart bars={await market.history(symbol, 10).catch(() => [])} currency={cur} /></div>}
          {tab === "fondamentaux" && <FinData symbol={symbol} quarterly={quarterly} currency={cur} />}
          {tab === "ratios" && (fin.length ? <Ratios groups={ratios(fin, quote)} currency={cur} /> : <p className="panel">Ratios indisponibles pour cette valeur.</p>)}
          {tab === "valorisation" && (last
            ? <Dcf symbol={symbol} price={quote.price} currency={cur} fcf0={last.freeCashFlow / last.sharesOut} histGrowth={cagr(fin.map((f) => f.freeCashFlow / f.sharesOut), 5)} />
            : <p className="panel">Données insuffisantes pour une valorisation.</p>)}
          {tab === "recap" && (
            <div className="recap">
              <div className="stackv">
                <div className="panel">
                  <h2>L&apos;entreprise en bref</h2>
                  <p style={{ margin: 0, maxWidth: "75ch" }}>{profile.description || "Description indisponible."}</p>
                  <div className="row" style={{ marginTop: 14, gap: 8 }}>
                    {[profile.sector, profile.industry, profile.country, profile.exchange, cur].filter(Boolean).map((t) => <span className="tag" key={t}>{t}</span>)}
                    {profile.website && <a className="tag" href={profile.website} target="_blank" rel="noreferrer">{profile.website.replace(/^https?:\/\//, "")}</a>}
                  </div>
                </div>
                {calls.length > 0 && (
                  <div className="panel">
                    <div className="phd"><h2>Notre call</h2><Link href="/calls">Tous les calls</Link></div>
                    {calls.slice(0, 1).map((c) => (
                      <div className="callcard" key={c.id}>
                        <p style={{ margin: 0, fontWeight: 600 }}>{c.title}</p>
                        <blockquote>{c.thesis}</blockquote>
                        <p className="mute sm" style={{ margin: 0 }}>Publié le {c.createdAt.toLocaleDateString("fr-FR")} à {money(c.entryPrice, c.currency)} · objectif {c.targetPrice ? money(c.targetPrice, c.currency) : "—"} · performance <b className={tone(quote.price / c.entryPrice - 1)}>{pct(quote.price / c.entryPrice - 1)}</b></p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="panel">
                <div className="phd"><h2>Au crible de la méthode</h2>{ev && <span className={`score${ev.score >= 70 ? " s-hi" : ""}`}>{ev.score}/100</span>}</div>
                {checks.length ? (
                  <ul className="points">{checks.map(([ok, t, d]) => <li key={t} className={ok ? "ok" : "ko"}><i>{ok ? "✓" : "✕"}</i><span><b>{t}</b><br /><span className="mute sm">{d}</span></span></li>)}</ul>
                ) : <p className="mute">Données financières insuffisantes.</p>}
                <p className="note">{STRATEGY.name} : critères chiffrés du pilier « entonnoir ». Le marché mère et la niche s&apos;apprécient dans l&apos;analyse.</p>
              </div>
            </div>
          )}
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
