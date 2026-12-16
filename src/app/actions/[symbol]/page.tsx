import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { cagr, metricSeries, ratios } from "@/lib/analysis";
import { compact, money, num, pct, tone } from "@/lib/format";
import { market } from "@/lib/market";
import { getUser } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { PriceChart } from "@/components/PriceChart";
import { Fundamentals } from "@/components/Fundamentals";
import { Ratios } from "@/components/Ratios";
import { Dcf } from "@/components/Dcf";
import { TransactionForm } from "@/components/TransactionForm";

const TABS = [["graphique", "Graphique"], ["fondamentaux", "Fondamentaux"], ["ratios", "Ratios"], ["valorisation", "Valorisation DCF"], ["profil", "Profil"]] as const;
type P = { params: Promise<{ symbol: string }>; searchParams: Promise<{ onglet?: string }> };

export async function generateMetadata({ params }: P) {
  const { symbol } = await params;
  return { title: decodeURIComponent(symbol).toUpperCase() };
}

export default async function StockPage({ params, searchParams }: P) {
  const symbol = decodeURIComponent((await params).symbol).toUpperCase();
  const { onglet } = await searchParams;
  const tab = TABS.find(([k]) => k === onglet)?.[0] ?? "graphique";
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
  if (user) {
    const db = await getDb();
    portfolios = await db.select({ id: schema.portfolios.id, name: schema.portfolios.name }).from(schema.portfolios).where(and(eq(schema.portfolios.userId, user.id)));
  }

  return (
    <>
      <section className="band">
        <div className="wrap">
          <div className="co-hd">
            <div>
              <div className="row" style={{ alignItems: "center", gap: 12 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {profile.logo && <img className="logoimg" src={profile.logo} alt="" />}
                {profile.sector && <span className="tag">{profile.sector}</span>}
                <span className="tag">{profile.exchange}</span>
              </div>
              <h1 style={{ marginTop: 10 }}>{profile.name} <span className="mute" style={{ fontSize: ".5em" }}>{symbol}</span></h1>
            </div>
            <div style={{ textAlign: "right" }}>
              <div className="big">{money(quote.price, cur)}</div>
              <span className={tone(quote.changePct)}>{money(quote.change, cur)} ({pct(quote.changePct, 2)}) aujourd&apos;hui</span>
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
          {tab === "fondamentaux" && (fin.length ? <Fundamentals metrics={metricSeries(fin)} years={fin.map((f) => f.year)} currency={cur} /> : <p className="panel">États financiers indisponibles pour cette valeur.</p>)}
          {tab === "ratios" && (fin.length ? <Ratios groups={ratios(fin, quote)} currency={cur} /> : <p className="panel">Ratios indisponibles pour cette valeur.</p>)}
          {tab === "valorisation" && (last
            ? <Dcf symbol={symbol} price={quote.price} currency={cur} fcf0={last.freeCashFlow / last.sharesOut} histGrowth={cagr(fin.map((f) => f.freeCashFlow / f.sharesOut), 5)} />
            : <p className="panel">Données insuffisantes pour une valorisation.</p>)}
          {tab === "profil" && (
            <div className="grid2">
              <div className="panel"><h2>Activité</h2><p style={{ margin: 0, maxWidth: "70ch" }}>{profile.description || "Description indisponible."}</p></div>
              <div className="panel">
                <h2>Fiche</h2>
                <table><tbody>
                  {[["Secteur", profile.sector], ["Industrie", profile.industry], ["Pays", profile.country], ["Place de cotation", profile.exchange], ["Devise", cur]].map(([a, b]) => <tr key={a}><td className="mute">{a}</td><td>{b || "—"}</td></tr>)}
                  {profile.website && <tr><td className="mute">Site</td><td><a href={profile.website} target="_blank" rel="noreferrer">{profile.website.replace(/^https?:\/\//, "")}</a></td></tr>}
                </tbody></table>
              </div>
            </div>
          )}
        </div>
      </section>
      {portfolios.length > 0 && (
        <section className="band" style={{ paddingTop: 0 }}>
          <div className="wrap panel">
            <h2>Ajouter à un portefeuille</h2>
            <TransactionForm portfolios={portfolios} symbol={symbol} defaultPrice={+quote.price.toFixed(2)} />
          </div>
        </section>
      )}
    </>
  );
}
