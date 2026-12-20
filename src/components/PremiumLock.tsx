import Link from "next/link";
import { PREMIUM, euro } from "@/lib/offers";

/** Encart affiché à la place d'une fonctionnalité Premium pour un compte gratuit. Aucune donnée réservée n'est envoyée au navigateur. */
export function PremiumLock({ title, text, compact }: { title: string; text: string; compact?: boolean }) {
  return (
    <div className={`plock${compact ? " sm" : ""}`}>
      <div className="plock-ghost" aria-hidden="true"><i /><i /><i /></div>
      <div className="plock-body">
        <span className="plock-tag">PREMIUM</span>
        <b>{title}</b>
        <p>{text}</p>
        <Link className="pill-btn dark" href="/abonnement">Débloquer pour {euro(PREMIUM.daily)} / jour</Link>
      </div>
    </div>
  );
}
