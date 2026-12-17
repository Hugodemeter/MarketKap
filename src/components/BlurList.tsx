import Link from "next/link";
import { PREMIUM, euro } from "@/lib/offers";

/** Faux noms et chiffres (leurres) : rien de réel n'est envoyé à un compte gratuit. */
const DECOYS: [string, string, string, string][] = [
  ["Entreprise mystère", "Thèse et objectif réservés", "+42 %", "en cours"],
  ["Pépite européenne", "Leader de sa niche", "+18 %", "en cours"],
  ["Mid-cap de croissance", "Marges en hausse", "+27 %", "en cours"],
  ["Pure player", "CA +25 % par an", "+9 %", "en cours"],
  ["Conviction 2027", "Objectif à 18 mois", "+35 %", "en cours"],
  ["Champion caché", "FCF en forte hausse", "+14 %", "en cours"],
  ["Leader de niche", "Dilution faible", "+22 %", "en cours"],
];
const COLORS = ["#CEFD85", "#cfe3ff", "#ffe0c2", "#e6d9ff", "#d4f5ec"];

/** Liste d'actions floutée avec l'offre Premium par-dessus. */
export function BlurList({ title, rows = 5 }: { title: string; rows?: number }) {
  return (
    <div className="blist">
      <div className="blist-rows" aria-hidden="true">
        {DECOYS.slice(0, rows).map(([n, t, p, s], i) => (
          <div className="li" key={n}>
            <span className="withlogo"><i className="blist-logo" style={{ background: COLORS[i % COLORS.length] }} /><span><b>{n}</b><small>{t}</small></span></span>
            <span />
            <span className="r"><b className="up">{p}</b><small>{s}</small></span>
          </div>
        ))}
      </div>
      <div className="blist-over">
        <span className="plock-tag">PREMIUM</span>
        <b>{title}</b>
        <Link className="pill-btn dark" href="/abonnement">Débloquer pour {euro(PREMIUM.daily)} / jour</Link>
      </div>
    </div>
  );
}
