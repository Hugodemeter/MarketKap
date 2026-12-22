"use client";

import { useEffect, useState } from "react";
import { WhopPay } from "./WhopPay";

export type TunnelOption = {
  key: string; offer: string; period: "mensuel" | "annuel"; title: string;
  /** Ligne sous le nom : ce que la formule apporte ou ce qui sera facturé. */
  sub: string;
  price: string; suffix: string; old?: string; save?: string;
  /** Code promo Whop appliqué d'office, et phrase qui rappelle le prix ensuite. */
  promo?: string; then?: string;
  /** Code du programme : ouvre le lien Whop avec les mois offerts. */
  code?: string;
};

/** Tunnel de paiement : à gauche la durée et la formule, à droite uniquement le formulaire Whop (qui affiche lui-même le montant à payer).
 * Sur téléphone, le formulaire vient juste après le choix ; les détails passent dessous. */
export function Tunnel({ options, initial, perks, email, returnUrl, code, foot, children }: {
  options: TunnelOption[]; initial: string; perks: Record<string, { title: string; items: string[] }>;
  email?: string; returnUrl: string; code?: { value: string; error?: string; note?: string }; foot?: React.ReactNode; children: React.ReactNode;
}) {
  const [sel, setSel] = useState(initial);
  const [chs, setChs] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const cur = options.find((o) => o.key === sel) ?? options[0];
  const ch = chs[cur.key];

  useEffect(() => {
    if (ch) return;
    let stop = false;
    setErr(null);
    fetch("/api/whop/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ offre: cur.offer, periode: cur.period, code: cur.code }) })
      .then(async (r) => {
        const j = (await r.json().catch(() => ({}))) as { ch?: string; ref?: string; error?: string };
        if (stop) return;
        if (!r.ok || !j.ch) setErr(j.error ?? "Le paiement n'a pas pu démarrer.");
        else setChs((m) => ({ ...m, [cur.key]: j.ch! }));
      })
      .catch(() => { if (!stop) setErr("Connexion impossible."); });
    return () => { stop = true; };
  }, [ch, attempt, cur.key, cur.offer, cur.period, cur.code]);

  const pick = (offer: string, period: string) => {
    const o = options.find((x) => x.offer === offer && x.period === period);
    if (o) setSel(o.key);
  };
  const shown = options.filter((o) => o.period === cur.period);
  const annual = options.find((o) => o.offer === cur.offer && o.period === "annuel");
  const list = perks[cur.offer];

  return (
    <div className="tn-grid">
      <div className="tn-left">
        <div className="tn-choose">
          {children}
          {annual && (
            <div className="tn-seg" role="group" aria-label="Facturation">
              <button type="button" aria-pressed={cur.period === "mensuel"} onClick={() => pick(cur.offer, "mensuel")}>Mensuel</button>
              <button type="button" aria-pressed={cur.period === "annuel"} onClick={() => pick(cur.offer, "annuel")}>Annuel{annual.save && <span className="tn-save">{annual.save}</span>}</button>
            </div>
          )}
          <div className="tn-opts" role="radiogroup" aria-label="Formule">
            {shown.map((o) => {
              const on = o.key === cur.key;
              return (
                <button key={o.key} type="button" role="radio" aria-checked={on} className={`tn-opt${on ? " on" : ""}`} onClick={() => setSel(o.key)}>
                  <span className="tn-dot" aria-hidden="true" />
                  <span className="tn-t"><b>{o.title}</b><small>{o.sub}</small></span>
                  <span className="tn-p"><span>{o.old && <s>{o.old}</s>}{o.price}</span><small>{o.suffix}</small></span>
                </button>
              );
            })}
          </div>
          {cur.then && <p className="tn-then">{cur.then}</p>}
        </div>
        <div className="tn-more">
          {list && <><h2>{list.title}</h2><ul className="tn-perks">{list.items.map((p) => <li key={p}>{p}</li>)}</ul></>}
          {code && (
            <form id="code" className="tn-code" action="/abonnement/choix#code">
              <input type="hidden" name="offre" value={cur.offer} />
              <input type="hidden" name="periode" value={cur.period} />
              <label htmlFor="tn-code">Tu as un code ? Applique-le ici</label>
              <span><input id="tn-code" name="code" defaultValue={code.value} placeholder="Ton code" autoComplete="off" autoCapitalize="characters" required /><button className="pill-btn dark">Appliquer</button></span>
              {code.error && <p className="pay-err" role="alert">{code.error}</p>}
              {code.note && <p className="tn-ok-code" role="status">{code.note}</p>}
            </form>
          )}
          {foot}
        </div>
      </div>

      <section className="tn-pane" aria-label="Paiement">
        <div className="tn-pay">
          {err ? <div className="tn-fail" role="alert"><p>{err}</p><button type="button" className="pill-btn dark" onClick={() => setAttempt((n) => n + 1)}>Réessayer</button></div>
            : ch ? <WhopPay key={ch} ch={ch} email={email} returnUrl={returnUrl} promo={cur.promo} />
            : <div className="tn-skel" role="status" aria-label="Préparation du paiement"><i /><i /><i /><i /><i /></div>}
        </div>
        <p className="tn-sec">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
          Paiement sécurisé, géré par Whop
        </p>
      </section>
    </div>
  );
}
