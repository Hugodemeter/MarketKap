import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { isAdvisor } from "@/lib/roles";
import { livePortfolio } from "@/lib/live";
import { market } from "@/lib/market";
import { deleteLivePosition, deleteLiveTrade, editLivePosition } from "@/lib/actions";
import { money, num, pct, tone } from "@/lib/format";
import { Kpi } from "@/components/Viz";
import { Logo } from "@/components/Logo";
import { EditPositionDialog } from "@/components/EditPositionDialog";
import { AddLiveTradeDialog } from "@/components/AddLiveTradeDialog";

export const metadata = { title: "Gérer Notre portefeuille" };
export const dynamic = "force-dynamic";

/** Admin : Notre portefeuille géré comme un portefeuille client (ajouter, modifier, retirer, historique). */
export default async function GererNotrePortefeuille() {
  const me = await requireUser();
  if (!isAdvisor(me)) notFound();
  const { positions, moves, perf } = await livePortfolio();
  const total = positions.reduce((s, p) => s + p.valueEur, 0);
  const cost = positions.reduce((s, p) => s + (p.valueEur / p.now) * p.avgCost, 0);
  const avg = positions.length ? positions.reduce((s, p) => s + p.perf, 0) / positions.length : null;
  const at = (d: Date) => d.toLocaleString("fr-FR", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Dubai" });

  return (
    <div className="wrap">
      <div className="pagehd">
        <div><h1>Notre portefeuille</h1><p className="mute"><Link href="/admin">Admin</Link> · gestion des lignes, comme un portefeuille client. <Link href="/stock-picks?onglet=portefeuille">Voir la page clients →</Link></p></div>
        <AddLiveTradeDialog />
      </div>

      <div className="kpi4">
        <Kpi hi icon="wallet" title="Valeur" value={money(total, "EUR", 0)} sub={`${positions.length} ligne${positions.length > 1 ? "s" : ""}`} />
        <Kpi icon="chart" title="Plus-value latente" value={money(total - cost, "EUR", 0)} sub={<b className={tone(total - cost)}>{perf == null ? "—" : pct(perf)}</b>} />
        <Kpi icon="target" title="P&L moyen" value={avg == null ? "—" : pct(avg)} sub="moyenne des lignes" />
        <Kpi icon="spark" title="Mouvements" value={String(moves.length)} sub="publiés depuis le début" />
      </div>

      <div className="panel" style={{ marginTop: 16 }}>
        <div className="phd"><h2>Positions</h2></div>
        {positions.length ? (
          <div className="scroll">
            <table className="stack">
              <thead><tr><th>Action</th><th>Quantité</th><th>PRU</th><th>Cours</th><th>Valeur (EUR)</th><th>+/- latente</th><th>Poids</th><th></th></tr></thead>
              <tbody>
                {positions.map((r) => {
                  const logo = market.logo(r.symbol);
                  return (
                    <tr key={r.symbol}>
                      <td><Link className="withlogo" href={`/actions/${encodeURIComponent(r.symbol)}`} style={{ textDecoration: "none" }}><Logo symbol={r.symbol} name={r.name} src={logo} size={32} /><span><b>{r.symbol}</b><span className="mute sm">{r.name}</span></span></Link></td>
                      <td>{num(r.quantity, r.quantity % 1 ? 4 : 0)}</td>
                      <td>{money(r.usd.avgCost, r.usd.currency)}</td>
                      <td>{money(r.usd.now, r.usd.currency)}</td>
                      <td>{money(r.valueEur, "EUR", 0)}</td>
                      <td className={tone(r.perf)}>{pct(r.perf)}</td>
                      <td>{pct(r.weight, 1, false)}</td>
                      <td><div className="rowact"><EditPositionDialog symbol={r.symbol} name={r.name} logo={logo} quantity={r.quantity} avgCost={r.avgCost} currency={r.currency} save={editLivePosition.bind(null, r.symbol)} /><form action={deleteLivePosition.bind(null, r.symbol)}><button className="x" title="Retirer la ligne et ses mouvements, sans alerte" aria-label={`Retirer ${r.symbol}`}>Retirer</button></form></div></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : <p className="mute">Aucune ligne. Cliquez sur « + Ajouter » pour publier un premier achat.</p>}
        <p className="note">« + Ajouter » publie un achat ou une vente et prévient les clients Premium. « Modifier » et « Retirer » corrigent une ligne sans alerte ; pour que les clients voient une vente, publiez-la avec « + Ajouter ».</p>
      </div>

      <div className="panel" style={{ marginTop: 16 }}>
        <h2>Historique des mouvements</h2>
        {moves.length ? (
          <div className="scroll">
            <table className="stack">
              <thead><tr><th>Date</th><th>Opération</th><th>Action</th><th>Quantité</th><th>Prix</th><th>Commentaire</th><th></th></tr></thead>
              <tbody>
                {moves.map((m) => (
                  <tr key={m.id}>
                    <td>{at(m.createdAt)}</td>
                    <td>{m.kind}</td>
                    <td><Link href={`/actions/${encodeURIComponent(m.symbol)}`}>{m.symbol}</Link></td>
                    <td>{num(m.quantity, m.quantity % 1 ? 4 : 0)}</td>
                    <td>{money(m.usd.price, m.usd.currency)}</td>
                    <td className="mute sm">{m.note ?? ""}</td>
                    <td><form action={deleteLiveTrade.bind(null, m.id)}><button className="x" aria-label={`Supprimer le mouvement ${m.symbol}`}>Supprimer</button></form></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="mute">Aucun mouvement.</p>}
      </div>
    </div>
  );
}
