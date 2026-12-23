import Link from "next/link";
import { money, pct, tone } from "@/lib/format";
import { COMPANY_CURRENCY } from "@/lib/market/usd";
import type { Call } from "@/db/schema";

/** « Ce qu'on vise » : objectif, potentiel et horizon d'un stock pick, en haut à droite de l'Aperçu. Prix en dollars au taux du jour (rate) ; sans taux, dans la devise de cotation. */
export function PickAim({ pick, price, rate, edit }: { pick: Call; price: number; rate?: number; edit: boolean }) {
  const open = pick.status === "open";
  const now = open ? (Number.isFinite(price) ? price : null) : pick.exitPrice;
  const perf = now != null ? now / pick.entryPrice - 1 : null;
  const target = pick.targetPrice;
  const up = target && open && now ? target / now - 1 : null;
  const way = target && open && now != null && target > pick.entryPrice ? Math.max(0, Math.min(1, (now - pick.entryPrice) / (target - pick.entryPrice))) : null;
  const show = (v: number) => (rate ? money(v * rate, COMPANY_CURRENCY) : money(v, pick.currency));
  const tiles = [
    ["Objectif de cours", target ? show(target) : "Non fixé"],
    ["Potentiel", up != null ? pct(up, 0) : "—"],
    ["Horizon", pick.horizon ?? "18 mois"],
    ["Statut", open ? "En cours" : "Clôturé"],
  ];
  return (
    <section className="rw-card aim">
      <div className="rw-hd"><h3>Ce qu&apos;on vise</h3>{edit && <Link href="?onglet=modifier" scroll={false}>Modifier</Link>}</div>
      <div className="aim-pf"><span>Depuis le pick ({show(pick.entryPrice)})</span><b className={tone(perf)}>{perf != null ? pct(perf, 1) : "—"}</b></div>
      <dl className="aim-g">{tiles.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {way != null && <div className="aim-way"><div><span>Chemin vers l&apos;objectif</span><span>{pct(way, 0, false)}</span></div><div className="aim-bar"><i style={{ width: `${way * 100}%` }} /></div></div>}
      <p className="aim-nt">Estimation de Scale Investor, sans garantie.</p>
    </section>
  );
}
