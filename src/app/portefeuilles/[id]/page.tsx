import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, desc, eq } from "drizzle-orm";
import { requireMember } from "@/lib/billing";
import { deletePosition, deleteTransaction } from "@/lib/actions";
import { getDb, schema } from "@/db";
import { portfolioStats } from "@/lib/stats";
import { compact, money, num, pct, tone } from "@/lib/format";
import { ValueChart } from "@/components/ValueChart";
import { AddStockDialog } from "@/components/AddStockDialog";
import { Logo } from "@/components/Logo";
import { EditPositionDialog } from "@/components/EditPositionDialog";
import { NewPortfolioButton, PortfolioMenu } from "@/components/PortfolioControls";
import { Donut, Kpi, PALETTE, Spark } from "@/components/Viz";

export const metadata = { title: "Portefeuille" };

export default async function PortfolioPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireMember();
  const db = await getDb();
  const all = await db.select().from(schema.portfolios).where(eq(schema.portfolios.userId, user.id)).orderBy(asc(schema.portfolios.createdAt));
  const P = all.find((p) => p.id === id);
  if (!P) notFound();
  const txs = await db.select().from(schema.transactions).where(eq(schema.transactions.portfolioId, id)).orderBy(desc(schema.transactions.tradeDate), desc(schema.transactions.createdAt));
  const s = await portfolioStats(txs);
  const { base, rows, total, cost } = s;

  return (
    <div className="wrap">
      <div className="pagehd">
        <div>
          <h1>{P.name}</h1>
          <div className="row" style={{ marginTop: 12, alignItems: "center" }}>
            <nav className="seg" aria-label="Portefeuilles">
              {all.map((p) => <Link key={p.id} href={`/portefeuilles/${p.id}`} aria-current={p.id === id ? "page" : undefined}>{p.name}</Link>)}
            </nav>
            <NewPortfolioButton />
            <PortfolioMenu id={P.id} name={P.name} />
          </div>
        </div>
        <AddStockDialog portfolios={[{ id: P.id, name: P.name }]} />
      </div>

      <div className="kpi4">
        <Kpi hi icon="wallet" title="Valeur" value={money(total, base, 0)} sub={`${rows.length} ligne${rows.length > 1 ? "s" : ""}`} />
        <Kpi icon="chart" title="Plus-value latente" value={money(total - cost, base, 0)} sub={<b className={tone(total - cost)}>{cost ? pct(total / cost - 1) : "—"}</b>} />
        <Kpi icon="target" title="Plus-values réalisées" value={money(s.realized, base, 0)} sub="ventes passées" />
        <Kpi icon="coins" title="Dividendes / an" value={money(s.divs, base, 0)} sub={<>rendement {total ? pct(s.divs / total, 2, false) : "—"}</>} />
      </div>

      <div className="dash">
        <div className="panel"><div className="phd"><h2>Évolution sur un an</h2></div><ValueChart points={s.series} currency={base} /></div>
        <div className="stackv">
        <div className="panel">
          <div className="phd"><h2>Répartition</h2><span className="mute sm">par secteur</span></div>
          {rows.length ? (
            <div className="donut dc-donut">
              <Donut parts={s.sectors} label={compact(total, base)} sub="investis" />
              <div className="dleg">{s.sectors.slice(0, 5).map(([n, v], i) => <div key={n}><i style={{ background: PALETTE[i % PALETTE.length] }} /><span>{n}</span><b>{pct(v / total, 0, false)}</b></div>)}</div>
            </div>
          ) : <p className="mute">La répartition s&apos;affichera avec vos premières positions.</p>}
        </div>
        <div className="panel">
          <h2>Par ligne</h2>
          <div className="alloc">{rows.map((r) => <div className="r" key={r.symbol}><span>{r.symbol}</span><span className="t"><i style={{ width: `${(r.value / total) * 100}%` }} /></span><span>{pct(r.value / total, 0, false)}</span></div>)}</div>
          {!rows.length && <p className="mute">La répartition s&apos;affichera avec vos positions.</p>}
        </div>
        </div>
      </div>

      <div className="panel" style={{ marginTop: 16 }}>
        <div className="phd"><h2>Positions</h2></div>
        {rows.length ? (
          <div className="scroll">
            <table className="stack">
              <thead><tr><th>Action</th><th>1 an</th><th>Quantité</th><th>PRU</th><th>Cours</th><th>Valeur ({base})</th><th>+/- latente</th><th>Poids</th><th></th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.symbol}>
                    <td><Link className="withlogo" href={`/actions/${encodeURIComponent(r.symbol)}`} style={{ textDecoration: "none" }}><Logo symbol={r.symbol} name={r.name} src={r.logo} size={32} /><span><b>{r.symbol}</b><span className="mute sm">{r.name}</span></span></Link></td>
                    <td><Spark values={r.spark} w={70} h={24} color={r.gainPct >= 0 ? "var(--up)" : "var(--dn)"} /></td>
                    <td>{num(r.quantity, r.quantity % 1 ? 4 : 0)}</td>
                    <td>{money(r.avgCost, r.currency)}</td>
                    <td>{money(r.price, r.currency)} <span className={`sm ${tone(r.day)}`}>{pct(r.day, 2)}</span></td>
                    <td>{money(r.value, base, 0)}</td>
                    <td className={tone(r.gain)}>{money(r.gain, base, 0)} · {pct(r.gainPct)}</td>
                    <td>{total ? pct(r.value / total, 1, false) : "—"}</td>
                    <td><div className="rowact"><EditPositionDialog portfolioId={P.id} symbol={r.symbol} name={r.name} logo={r.logo} quantity={r.quantity} avgCost={r.avgCost} currency={r.currency} /><form action={deletePosition.bind(null, P.id, r.symbol)}><button className="x" title="Retirer l'action et ses transactions" aria-label={`Retirer ${r.symbol} du portefeuille`}>Retirer</button></form></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="mute">Aucune position ouverte. Cliquez sur « Ajouter une action » pour enregistrer votre premier achat.</p>}
        {s.currencies.some((c) => c !== base) && <p className="note">Valeurs converties en {base} au taux de change actuel. « Retirer » efface l&apos;action et toutes ses transactions ; pour garder l&apos;historique, enregistrez plutôt une vente.</p>}
      </div>

      <div className="panel" style={{ marginTop: 16 }}>
        <h2>Historique des transactions</h2>
        {txs.length ? (
          <div className="scroll">
            <table className="stack">
              <thead><tr><th>Date</th><th>Opération</th><th>Action</th><th>Quantité</th><th>Prix</th><th></th></tr></thead>
              <tbody>
                {txs.map((t) => (
                  <tr key={t.id}>
                    <td>{new Date(t.tradeDate + "T12:00:00").toLocaleDateString("fr-FR")}</td>
                    <td>{t.type === "buy" ? "Achat" : "Vente"}</td>
                    <td><Link href={`/actions/${encodeURIComponent(t.symbol)}`}>{t.symbol}</Link></td>
                    <td>{num(t.quantity, t.quantity % 1 ? 4 : 0)}</td>
                    <td>{money(t.price, t.currency)}</td>
                    <td><form action={deleteTransaction.bind(null, P.id, t.id)}><button className="x" aria-label={`Supprimer la transaction ${t.symbol} du ${t.tradeDate}`}>Supprimer</button></form></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="mute">Aucune transaction.</p>}
      </div>
    </div>
  );
}
