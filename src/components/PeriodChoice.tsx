"use client";
import { useState } from "react";
import { WELCOME, euro } from "@/lib/offers";

type O = { id: string; name: string; monthly: number; yearly: number };

/** Deux cartes Mensuel / Annuel, puis un bouton qui ouvre le paiement Stripe pour la période choisie. */
export function PeriodChoice({ offer: o, welcome, initial }: { offer: O; welcome: boolean; initial: "mensuel" | "annuel" }) {
  const [p, setP] = useState(initial);
  const first = Math.round(o.monthly * (100 - WELCOME.percent)) / 100;
  const save = Math.round((1 - o.yearly / (o.monthly * 12)) * 100);
  const perMonth = euro(+(o.yearly / 12).toFixed(2));
  return (
    <>
      <div className="cho-opts" role="group" aria-label="Facturation">
        <button type="button" className="cho-opt" aria-pressed={p === "mensuel"} onClick={() => setP("mensuel")}>
          <span className="k">Mensuel{welcome && <span className="save">-{WELCOME.percent} % le 1er mois</span>}</span>
          <b>{euro(welcome ? first : o.monthly)}</b>
          <span className="bill">{welcome ? `le 1er mois, puis ${euro(o.monthly)} facturés chaque mois` : `facturés chaque mois`}</span>
        </button>
        <button type="button" className="cho-opt" aria-pressed={p === "annuel"} onClick={() => setP("annuel")}>
          <span className="k">Annuel{save > 0 && <span className="save">-{save} %</span>}</span>
          <b>{euro(o.yearly)}</b>
          <span className="bill">facturés une fois par an</span>
          <span className="sub">soit {perMonth}/mois</span>
        </button>
      </div>
      <a className="lh-btn dark cho-go" href={`/abonnement/paiement?offre=${o.id}&periode=${p}`}>
        Continuer vers le paiement · {p === "annuel" ? `${euro(o.yearly)}/an` : welcome ? `${euro(first)} le 1er mois` : `${euro(o.monthly)}/mois`}
      </a>
    </>
  );
}
