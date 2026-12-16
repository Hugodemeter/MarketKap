import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, desc, eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { deleteTransaction } from "@/lib/actions";
import { getDb, schema } from "@/db";
import { BASE_CURRENCY, market } from "@/lib/market";
import type { Bar, Quote } from "@/lib/market/types";
import { positionsFrom, quantityAt } from "@/lib/portfolio";
import { money, num, pct, tone } from "@/lib/format";
import { ValueChart } from "@/components/ValueChart";
import { TransactionForm } from "@/components/TransactionForm";
import { NewPortfolioButton, PortfolioMenu } from "@/components/PortfolioControls";

export const metadata = { title: "Portefeuille" };

export default async function PortfolioPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const db = await getDb();
  const all = await db.select().from(schema.portfolios).where(eq(schema.portfolios.userId, user.id)).orderBy(asc(schema.portfolios.createdAt));
  const P = all.find((p) => p.id === id);
  if (!P) notFound();
  const txs = await db.select().from(schema.transactions).where(eq(schema.transactions.portfolioId, id)).orderBy(desc(schema.transactions.tradeDate), desc(schema.transactions.createdAt));

  const base = BASE_CURRENCY;
  const positions = positionsFrom(txs);
  const open = positions.filter((p) => p.quantity > 0);
  const symbols = [...new Set(txs.map((t) => t.symbol))];
  const currencies = [...new Set(positions.map((p) => p.currency))];

  const [quotes, fxList, profiles, fins, hists] = await Promise.all([
    market.quotes(open.map((p) => p.symbol)).catch(() => [] as Quote[]),
    Promise.all(currencies.map(async (c) => [c, await market.fx(c, base).catch(() => NaN)] as const)),
    Promise.all(open.map((p) => market.profile(p.symbol).catch(() => null))),
    Promise.all(open.map((p) => market.financials(p.symbol).catch(() => []))),
    Promise.all(symbols.map((s) => market.history(s, 1).catch(() => [] as Bar[]))),
  ]);
  const fx = Object.fromEntries(fxList);
  const qOf = Object.fromEntries(quotes.map((q) => [q.symbol, q]));

  const rows = open.map((p, i) => {
    const q = qOf[p.symbol], rate = fx[p.currency] ?? NaN;
    const price = q?.price ?? NaN, value = p.quantity * price * rate, cost = p.invested * rate;
    const f = fins[i].at(-1);
    const dps = f ? f.dividendsPaid / f.sharesOut : 0;
    return { ...p, name: q?.name ?? p.symbol, sector: profiles[i]?.sector || "Autre", price, value, cost, gain: value - cost, gainPct: price / p.avgCost - 1, day: q?.changePct ?? 0, dividends: p.quantity * dps * rate };
  }).sort((a, b) => b.value - a.value);
  const total = rows.reduce((s, r) => s + (r.value || 0), 0);
  const cost = rows.reduce((s, r) => s + r.cost, 0);
  const day = rows.reduce((s, r) => s + (r.value * r.day) / (1 + r.day) || 0, 0);
  const divs = rows.reduce((s, r) => s + r.dividends, 0);
  const realized = positions.reduce((s, p) => s + p.realized * (fx[p.currency] ?? 1), 0);

  const bySector = new Map<string, number>();
  rows.forEach((r) => bySector.set(r.sector, (bySector.get(r.sector) ?? 0) + r.value));
  const sectors = [...bySector].sort((a, b) => b[1] - a[1]);

  // Historique sur un an : quantités détenues à chaque date × cours de clôture (taux de change actuel).
  const dates = [...new Set(hists.flat().map((b) => b.time))].sort();
  const points = dates.map((d) => ({ time: d, value: 0, invested: 0 }));
  symbols.forEach((s, k) => {
    const closes = new Map(hists[k].map((b) => [b.time, b.close]));
    const qty = quantityAt(txs, s, dates);
    const rate = fx[txs.find((t) => t.symbol === s)!.currency] ?? 1;
    let last = 0;
    dates.forEach((d, i) => { last = closes.get(d) ?? last; points[i].value += qty[i] * last * rate; });
  });
  const chron = [...txs].reverse();
  dates.forEach((d, i) => {
    points[i].invested = positionsFrom(chron.filter((t) => t.tradeDate <= d)).reduce((s, p) => s + p.invested * (fx[p.currency] ?? 1), 0);
  });
  const firstHeld = points.findIndex((p) => p.value > 0);
  const series = firstHeld < 0 ? [] : points.slice(firstHeld);

  return (
    <>
      <section className="band">
        <div className="wrap">
          <div className="row" style={{ marginBottom: 18, alignItems: "center" }}>
            <nav className="seg" aria-label="Portefeuilles">
              {all.map((p) => <Link key={p.id} href={`/portefeuilles/${p.id}`} aria-current={p.id === id ? "page" : undefined}>{p.name}</Link>)}
            </nav>
            <NewPortfolioButton />
            <PortfolioMenu id={P.id} name={P.name} />
          </div>
          <div className="hero">
            <div>
              <p className="mute" style={{ margin: "0 0 6px" }}>Valeur de {P.name}</p>
              <div className="big">{money(total, base, 0)}</div>
              <div className="kpis">
                <div><span className="mute sm">Plus-value latente</span><b className={tone(total - cost)}>{money(total - cost, base, 0)}</b><span className={`sm ${tone(total - cost)}`}>{cost ? pct(total / cost - 1) : "—"}</span></div>
                <div><span className="mute sm">Aujourd&apos;hui</span><b className={tone(day)}>{money(day, base, 0)}</b></div>
                <div><span className="mute sm">Plus-values réalisées</span><b className={tone(realized)}>{money(realized, base, 0)}</b></div>
                <div><span className="mute sm">Dividendes / an (estim.)</span><b>{money(divs, base, 0)}</b><span className="sm mute">rendement {total ? pct(divs / total, 2, false) : "—"}</span></div>
              </div>
            </div>
            <div className="panel"><h3 style={{ marginBottom: 8 }}>Évolution sur un an</h3><ValueChart points={series} currency={base} /></div>
          </div>
        </div>
      </section>

      <section className="band" style={{ paddingTop: 0 }}>
        <div className="wrap grid2">
          <div className="stackv">
            <div className="panel">
              <h2>Positions</h2>
              {rows.length ? (
                <div className="scroll">
                  <table className="stack">
                    <thead><tr><th>Action</th><th>Quantité</th><th>PRU</th><th>Cours</th><th>Valeur ({base})</th><th>+/- latente</th><th>Poids</th></tr></thead>
                    <tbody>
                      {rows.map((r) => (
                        <tr key={r.symbol}>
                          <td><Link href={`/actions/${encodeURIComponent(r.symbol)}`}>{r.symbol}</Link> <span className="mute sm">{r.name}</span></td>
                          <td>{num(r.quantity, r.quantity % 1 ? 4 : 0)}</td>
                          <td>{money(r.avgCost, r.currency)}</td>
                          <td>{money(r.price, r.currency)} <span className={`sm ${tone(r.day)}`}>{pct(r.day, 2)}</span></td>
                          <td>{money(r.value, base, 0)}</td>
                          <td className={tone(r.gain)}>{money(r.gain, base, 0)} · {pct(r.gainPct)}</td>
                          <td>{total ? pct(r.value / total, 1, false) : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <p className="mute">Aucune position ouverte. Enregistrez un premier achat ci-dessous.</p>}
              {currencies.some((c) => c !== base) && <p className="note">Valeurs converties en {base} au taux de change actuel.</p>}
            </div>
            <div className="panel">
              <h2>Nouvelle transaction</h2>
              <TransactionForm portfolios={[{ id: P.id, name: P.name }]} />
            </div>
            <div className="panel">
              <h2>Historique des transactions</h2>
              {txs.length ? (
                <div className="scroll">
                  <table className="stack">
                    <thead><tr><th>Date</th><th>Opération</th><th>Action</th><th>Quantité</th><th>Prix</th><th>Frais</th><th></th></tr></thead>
                    <tbody>
                      {txs.map((t) => (
                        <tr key={t.id}>
                          <td>{new Date(t.tradeDate + "T12:00:00").toLocaleDateString("fr-FR")}</td>
                          <td>{t.type === "buy" ? "Achat" : "Vente"}</td>
                          <td><Link href={`/actions/${encodeURIComponent(t.symbol)}`}>{t.symbol}</Link></td>
                          <td>{num(t.quantity, t.quantity % 1 ? 4 : 0)}</td>
                          <td>{money(t.price, t.currency)}</td>
                          <td>{money(t.fees, t.currency)}</td>
                          <td><form action={deleteTransaction.bind(null, P.id, t.id)}><button className="x" aria-label={`Supprimer la transaction ${t.symbol} du ${t.tradeDate}`}>Supprimer</button></form></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <p className="mute">Aucune transaction.</p>}
            </div>
          </div>
          <div className="panel" style={{ alignSelf: "start" }}>
            <h2>Répartition par secteur</h2>
            <div className="alloc">{sectors.map(([s, v]) => <div className="r" key={s}><span>{s}</span><span className="t"><i style={{ width: `${(v / total) * 100}%` }} /></span><span>{pct(v / total, 0, false)}</span></div>)}</div>
            <h2 style={{ marginTop: 28 }}>Par ligne</h2>
            <div className="alloc">{rows.map((r) => <div className="r" key={r.symbol}><span>{r.symbol}</span><span className="t"><i style={{ width: `${(r.value / total) * 100}%` }} /></span><span>{pct(r.value / total, 0, false)}</span></div>)}</div>
            {!rows.length && <p className="mute">La répartition s&apos;affichera avec vos positions.</p>}
          </div>
        </div>
      </section>
    </>
  );
}
