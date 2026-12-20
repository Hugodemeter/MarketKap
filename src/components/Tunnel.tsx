"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { WhopPay } from "./WhopPay";

export type TunnelOption = {
  key: string; offer: string; period: "mensuel" | "annuel"; name: string; title: string; sub: string;
  price: string; suffix: string; amount: string; old?: string; save?: string; badge?: string; perks?: string[];
  /** Formule atteignable seulement par l'interrupteur « Ajouter VIP ». */
  hidden?: boolean;
};

/** Tunnel de paiement, étape « Options et paiement » : upsell présélectionné à gauche, récapitulatif + formulaire Whop intégré à droite. */
export function Tunnel({ options, initial, summary, vipOf, email, returnUrl, change, know }: {
  options: TunnelOption[]; initial: string; summary: Record<string, string[]>; vipOf: Record<string, string>;
  email?: string; returnUrl: string; change: string; know?: React.ReactNode;
}) {
  const [sel, setSel] = useState(initial);
  const [cgv, setCgv] = useState(false);
  const [chs, setChs] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const cur = options.find((o) => o.key === sel) ?? options[0];
  const ch = chs[cur.key];

  useEffect(() => {
    if (!cgv || ch) return;
    let stop = false;
    setErr(null);
    fetch("/api/whop/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ offre: cur.offer, periode: cur.period, cgv: true }) })
      .then(async (r) => {
        const j = (await r.json().catch(() => ({}))) as { ch?: string; ref?: string; error?: string };
        if (stop) return;
        if (!r.ok || !j.ch) setErr(j.error ?? "Le paiement n'a pas pu démarrer.");
        else setChs((m) => ({ ...m, [cur.key]: j.ch! }));
      })
      .catch(() => { if (!stop) setErr("Connexion impossible. Réessaie."); });
    return () => { stop = true; };
  }, [cgv, ch, cur.key, cur.offer, cur.period]);

  const vipKey = vipOf[cur.key];
  const baseKey = Object.keys(vipOf).find((k) => vipOf[k] === cur.key);
  const toggleKey = vipKey ?? baseKey;
  const vipOn = !vipKey && !!baseKey;

  return (
    <div className="tn-grid">
      <div className="tn-opts" role="radiogroup" aria-label="Formule">
        {options.filter((o) => !o.hidden).map((o) => {
          const on = o.key === sel;
          const hero = !!o.badge;
          return (
            <button key={o.key} type="button" role="radio" aria-checked={on} className={`tn-opt${hero ? " hero" : ""}${on ? " on" : ""}`} onClick={() => setSel(o.key)}>
              <span className="tn-r">
                <span className="tn-dot" aria-hidden="true" />
                <span className="tn-t"><b>{o.title}</b>{!hero && <small>{o.sub}</small>}</span>
                {hero ? <span className="tn-badge">{o.badge}</span> : <span className="tn-p">{o.price}<small>{o.suffix}</small></span>}
              </span>
              {hero && (
                <>
                  <span className="tn-price"><span className="big">{o.price}</span>{o.old && <s>{o.old}</s>}{o.save && <span className="tn-save">{o.save}</span>}</span>
                  <span className="tn-eq">{o.sub}</span>
                  {o.perks && <span className="tn-perks">{o.perks.map((p) => <span key={p}>✓ {p}</span>)}</span>}
                </>
              )}
            </button>
          );
        })}
        {know}
      </div>

      <aside className="tn-sum">
        <div className="tn-sh"><b>Récapitulatif</b><Link href={change}>Changer d&apos;offre</Link></div>
        <div className="tn-k">{cur.name.toUpperCase()}</div>
        <ul>{(summary[cur.offer] ?? []).map((p) => <li key={p}>{p}</li>)}</ul>
        {toggleKey && (
          <button type="button" className="tn-add" role="switch" aria-checked={vipOn} onClick={() => setSel(toggleKey)}>
            <span><b>Ajouter VIP</b><small>+ assistant IA personnalisé</small></span>
            <span className={`tn-tg${vipOn ? " on" : ""}`} aria-hidden="true" />
          </button>
        )}
        <div className="tn-line"><span>{cur.name}</span><span>{cur.amount}</span></div>
        <div className="tn-tot"><span>À payer aujourd&apos;hui</span><span className="big">{cur.amount}</span></div>
        <label className="tn-cgv">
          <input type="checkbox" checked={cgv} onChange={(e) => setCgv(e.target.checked)} />
          <span>J&apos;accepte les <Link href="/cgv" target="_blank">CGV</Link> et je demande l&apos;accès immédiat. Je reconnais perdre ainsi mon droit de rétractation de 14 jours, le service commençant dès le paiement.</span>
        </label>
        <div className="tn-pay">
          {!cgv ? <p className="tn-wait">Coche la case ci-dessus pour afficher le paiement.</p>
            : err ? <p className="pay-err">{err}</p>
            : ch ? <WhopPay key={ch} ch={ch} email={email} returnUrl={returnUrl} />
            : <p className="tn-wait">Préparation du paiement sécurisé…</p>}
        </div>
        <p className="tn-sec">🔒 Paiement sécurisé par Whop · Carte, Apple Pay</p>
      </aside>
    </div>
  );
}
