import Link from "next/link";
import { isPremium, requireMember } from "@/lib/billing";
import { isAdvisor } from "@/lib/roles";
import { livePortfolio, markLiveSeen } from "@/lib/live";
import { deleteLiveTrade } from "@/lib/actions";
import { market } from "@/lib/market";
import { money, num, pct, tone } from "@/lib/format";
import { Logo } from "@/components/Logo";
import { Kpi } from "@/components/Viz";
import { PremiumLock } from "@/components/PremiumLock";
import { LiveTradeForm } from "@/components/LiveTradeForm";
import { AutoRefresh, NotifyButton } from "@/components/LiveWatcher";

export const metadata = { title: "Notre portefeuille" };
export const dynamic = "force-dynamic";

const ago = (d: Date) => {
  const s = (Date.now() - d.getTime()) / 1000;
  if (s < 60) return "à l'instant";
  if (s < 3600) return `il y a ${Math.floor(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`;
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Paris" });
};
const at = (d: Date) => d.toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });

/** Notre portefeuille réel, en direct : lignes, poids, performance et journal des achats et ventes. Premium. */
export default async function NotrePortefeuille() {
  const user = await requireMember();
  const premium = isPremium(user), advisor = isAdvisor(user);
  const head = (
    <div className="pagehd">
      <div>
        <h1 className="lv-h">Notre portefeuille <span className="lv-live"><i />En direct</span></h1>
        <p className="mute">Les achats et ventes que nous faisons sur notre propre portefeuille, publiés au moment où nous les passons.</p>
      </div>
      {premium && <NotifyButton />}
    </div>
  );
  if (!premium) {
    return (
      <div className="wrap">
        {head}
        <PremiumLock title="Suivez notre portefeuille en temps réel" text="Chaque achat et chaque vente que nous faisons, avec le poids de la ligne et notre commentaire, et une alerte dès qu'un mouvement est publié." />
      </div>
    );
  }
  const { positions, moves, perf } = await livePortfolio();
  await markLiveSeen(user.id);
  const last = moves[0];
  return (
    <div className="wrap lv">
      <AutoRefresh seconds={30} />
      {head}
      <div className="kpi4 three" style={{ marginBottom: 16 }}>
        <Kpi hi icon="chart" title="Performance latente" value={perf == null ? "—" : pct(perf)} sub="des lignes en portefeuille, depuis l'achat" />
        <Kpi icon="wallet" title="Lignes" value={String(positions.length)} sub="objectif 8 à 10, une par secteur" />
        <Kpi icon="spark" title="Dernier mouvement" value={last ? ago(last.createdAt) : "—"} sub={last ? `${last.side === "buy" ? "Achat" : "Vente"} · ${last.name}` : "aucun pour l'instant"} />
      </div>

      {advisor && (
        <section className="panel" style={{ marginBottom: 16 }}>
          <div className="phd"><h2>Publier un mouvement</h2><span className="mute sm">Visible seulement par toi</span></div>
          <LiveTradeForm />
        </section>
      )}

      <div className="lv-grid">
        <section className="panel">
          <div className="phd"><h2>Les lignes</h2><span className="mute sm">Cours mis à jour toutes les 30 s</span></div>
          {positions.length ? (
            <ul className="lv-pos">
              {positions.map((p) => (
                <li key={p.symbol}>
                  <Link href={`/actions/${encodeURIComponent(p.symbol)}`} className="lv-pos-n"><Logo symbol={p.symbol} name={p.name} src={market.logo(p.symbol)} size={36} /><span><b>{p.name}</b><small>{p.symbol.split(".")[0]} · depuis le {p.since.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" })}</small></span></Link>
                  <span className="lv-w"><b>{pct(p.weight, 1, false)}</b><i style={{ width: `${Math.round(p.weight * 100)}%` }} /></span>
                  <span className="lv-pr"><small>PRU {money(p.avgCost, p.currency)}</small><small>Cours {money(p.now, p.currency)}</small></span>
                  <b className={`lv-pf ${tone(p.perf)}`}>{pct(p.perf)}</b>
                  {advisor && <small className="mute lv-q">{num(p.quantity, p.quantity % 1 ? 2 : 0)} titres</small>}
                </li>
              ))}
            </ul>
          ) : <p className="mute">Aucune ligne publiée pour l&apos;instant. Les positions apparaîtront ici dès le premier achat.</p>}
        </section>

        <section className="panel">
          <div className="phd"><h2>Les mouvements</h2></div>
          {moves.length ? (
            <ol className="lv-moves">
              {moves.map((m) => (
                <li key={m.id}>
                  <span className={`lv-side ${m.side}`}>{m.side === "buy" ? "Achat" : "Vente"}</span>
                  <div>
                    <b>{m.name}</b> <span className="mute sm">{m.kind}{m.weightAfter != null && m.kind !== "Vente totale" && m.kind !== "Vente" ? ` · ${pct(m.weightAfter, 0, false)} du portefeuille` : ""}</span>
                    <small className="mute">{at(m.createdAt)} · à {money(m.price, m.currency)}{advisor ? ` · ${num(m.quantity, m.quantity % 1 ? 2 : 0)} titres` : ""}</small>
                    {m.note && <p>{m.note}</p>}
                  </div>
                  {advisor && <form action={deleteLiveTrade.bind(null, m.id)}><button className="lv-del" aria-label="Supprimer ce mouvement" title="Supprimer">×</button></form>}
                </li>
              ))}
            </ol>
          ) : <p className="mute">Le journal des achats et ventes s&apos;affichera ici.</p>}
        </section>
      </div>
      <p className="mute sm" style={{ marginTop: 16 }}>Ces mouvements sont publiés à titre d&apos;information sur notre propre portefeuille. Ils ne constituent pas un conseil en investissement personnalisé : chaque investisseur reste seul juge de ses décisions. Investir en Bourse comporte un risque de perte en capital.</p>
    </div>
  );
}
