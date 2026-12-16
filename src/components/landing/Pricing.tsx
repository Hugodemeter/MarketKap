"use client";
import Link from "next/link";
import { useState } from "react";
import { OFFERS } from "@/lib/offers";

const eur = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(0)} €`;

/** Les trois formules, avec bascule mensuel / annuel (l'annuel offre 2 mois). */
/** `to` : « inscription » depuis l'accueil, « paiement » depuis l'app (compte déjà créé). */
export function Pricing({ to = "inscription", current }: { to?: "inscription" | "paiement"; current?: string | null }) {
  const [yearly, setYearly] = useState(true);
  return (
    <>
      <div className="lh-toggle" role="group" aria-label="Période de facturation">
        <button type="button" className={yearly ? "" : "on"} onClick={() => setYearly(false)}>Mensuel</button>
        <button type="button" className={yearly ? "on" : ""} onClick={() => setYearly(true)}>Annuel<i>2 mois offerts</i></button>
      </div>
      <div className="lh-tiers">
        {OFFERS.map((o) => (
          <div className={`lh-tier${o.popular ? " pop" : ""}`} key={o.id}>
            {o.popular && <span className="lh-badge">Le plus choisi</span>}
            <h3>{o.name}</h3>
            <p className="lh-d">{o.desc}</p>
            <div className="lh-price">{eur(yearly ? Math.round(o.yearly / 12) : o.monthly)}<small> / mois</small></div>
            <div className="lh-yr">{yearly ? `${o.yearly} € par an, ou ${o.monthly} € au mois` : `ou ${o.yearly} € par an, soit 2 mois offerts`}</div>
            <Link className={`lh-btn ${o.popular ? "lime" : o.id === "cercle" ? "dark" : "ghost"}`} href={`${to === "paiement" ? "/abonnement/paiement" : "/inscription"}?offre=${o.id}&periode=${yearly ? "annuel" : "mensuel"}`}>
              {current === o.id ? "Ta formule actuelle" : o.id === "cercle" ? "Rejoindre le Cercle" : `Choisir ${o.name}`}
            </Link>
            {o.includes && <div className="lh-inc">{o.includes}</div>}
            <ul>
              {o.perks.map((p) => <li key={p}>{p}</li>)}
              {o.missing?.map((p) => <li className="x" key={p}>{p}</li>)}
            </ul>
          </div>
        ))}
      </div>
    </>
  );
}
