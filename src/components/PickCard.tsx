import Link from "next/link";
import { Logo } from "@/components/Logo";
import { money, pct, tone } from "@/lib/format";
import { PREMIUM, euro } from "@/lib/offers";
import type { TopPick } from "@/lib/toppick";

/** Grande carte « pick » (année ou semaine). Sans `pick`, carte floutée : seul un faux contenu est rendu, aucune donnée réelle. */
export function PickFeature({ kicker, pick, locked, big, href }: { kicker: string; pick?: TopPick | null; locked?: boolean; big?: boolean; href?: string }) {
  const cls = `pf${big ? " big" : ""}`;
  if (locked || !pick) {
    return (
      <div className={`${cls} locked`}>
        <div className="pf-blur" aria-hidden="true">
          <span className="pf-k">{kicker}</span>
          <div className="pf-h"><i className="pf-logo" /><span><b>Entreprise mystère</b><small>XXXX · Secteur</small></span></div>
          <p>La thèse complète, le prix d&apos;entrée et l&apos;objectif de cours de notre conviction.</p>
          <div className="pf-n"><span><small>Cours</small><b>00,00 €</b></span><span><small>Depuis le pick</small><b>+00 %</b></span><span><small>Objectif</small><b>00,00 €</b></span></div>
        </div>
        <div className="pf-over">
          <span className="plock-tag">PREMIUM</span>
          <b>{kicker}</b>
          <Link className="pill-btn lime" href="/abonnement">Débloquer pour {euro(PREMIUM.daily)} / jour</Link>
        </div>
      </div>
    );
  }
  const perf = pick.entryPrice ? pick.price / pick.entryPrice - 1 : null;
  const up = pick.targetPrice ? pick.targetPrice / pick.price - 1 : null;
  return (
    <Link className={cls} href={href ?? `/actions/${encodeURIComponent(pick.symbol)}`}>
      <span className="pf-k">{kicker}</span>
      <div className="pf-h"><Logo symbol={pick.symbol} name={pick.name} src={pick.logo} size={big ? 52 : 42} /><span><b>{pick.name}</b><small>{pick.symbol}</small></span></div>
      <p>{pick.title}</p>
      {big && pick.thesis && <blockquote>{pick.thesis.length > 260 ? pick.thesis.slice(0, 257) + "…" : pick.thesis}</blockquote>}
      <div className="pf-n">
        <span><small>Cours</small><b>{money(pick.price, pick.currency)}</b></span>
        {perf != null && <span><small>Depuis le pick</small><b className={tone(perf)}>{pct(perf)}</b></span>}
        {pick.targetPrice != null && <span><small>Objectif</small><b>{money(pick.targetPrice, pick.currency)}</b></span>}
        {up != null && big && <span><small>Potentiel</small><b>{pct(up)}</b></span>}
      </div>
    </Link>
  );
}
