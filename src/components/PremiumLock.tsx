import Link from "next/link";
import { PREMIUM, VIP, euro } from "@/lib/offers";

/** Encart affiché à la place d'une fonctionnalité Premium pour un compte gratuit. Aucune donnée réservée n'est envoyée au navigateur. */
/** `vip` : fonctionnalité réservée à l'offre VIP (étiquette et bouton VIP). */
export function PremiumLock({ title, text, compact, vip }: { title: string; text: string; compact?: boolean; vip?: boolean }) {
  return (
    <div className={`plock${compact ? " sm" : ""}`}>
      <div className="plock-ghost" aria-hidden="true"><i /><i /><i /></div>
      <div className="plock-body">
        <span className="plock-tag">{vip ? "VIP" : "PREMIUM"}</span>
        <b>{title}</b>
        <p>{text}</p>
        {vip
          ? <Link className="pill-btn dark" href="/abonnement">Passer VIP pour {euro(VIP.monthly)} / mois</Link>
          : <Link className="pill-btn dark" href="/abonnement">Débloquer pour {euro(PREMIUM.daily)} / jour</Link>}
      </div>
    </div>
  );
}
