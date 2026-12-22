"use client";

import { useEffect, useState } from "react";
import { WhopPay } from "./WhopPay";

export type TunnelOption = {
  key: string; offer: string; period: "mensuel" | "annuel"; name: string; title: string;
  /** Prix affiché dans le choix, et montant prélevé aujourd'hui. */
  price: string; suffix: string; amount: string; old?: string; save?: string;
  /** Code promo Whop appliqué d'office, et phrase qui rappelle le prix ensuite. */
  promo?: string; then?: string;
  /** Code d'accès : ouvre le lien Whop avec les mois offerts. */
  code?: string;
};

/** Ordinateur : offre à gauche, paiement à droite. Téléphone : choix de l'offre avec bouton « Continuer » figé en bas, puis écran de paiement. */
export function Tunnel({ options, initial, summary, save, email, returnUrl, code, codeError, promoCode, know }: {
  options: TunnelOption[]; initial: string; summary: Record<string, string[]>; save: number;
  email?: string; returnUrl: string; code: string; codeError: string | null; promoCode: string | null; know?: React.ReactNode;
}) {
  const [sel, setSel] = useState(initial);
  const [open, setOpen] = useState(!!codeError);
  // Téléphone seulement. Avec un code déjà saisi, on revient directement au paiement.
  const [paying, setPaying] = useState(!!code);
  useEffect(() => {
    const back = () => setPaying(window.location.hash === "#paiement");
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);
  const go = (pay: boolean) => {
    // Le bouton retour du téléphone ramène au choix de l'offre.
    if (pay) window.history.pushState(null, "", "#paiement");
    else window.history.replaceState(null, "", window.location.pathname + window.location.search);
    setPaying(pay);
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  const [chs, setChs] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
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
      .catch(() => { if (!stop) setErr("Connexion impossible. Réessaie."); });
    return () => { stop = true; };
  }, [ch, cur.key, cur.offer, cur.period, cur.code]);

  const periods = [...new Set(options.map((o) => o.period))];
  const applied = !codeError && (promoCode || cur.code) ? code : null;
  const here = `/abonnement/choix?offre=${cur.offer}&periode=${cur.period}`;

  return (
    <div className={`tn-grid${paying ? " paying" : ""}`}>
      <div className="tn-opts">
        <div className="tn-choice">
          {periods.length > 1 && (
            <div className="tn-seg" role="radiogroup" aria-label="Facturation">
              {periods.map((p) => (
                <button key={p} type="button" role="radio" aria-checked={cur.period === p} onClick={() => setSel(`${cur.offer}_${p}`)}>
                  {p === "mensuel" ? "Mensuel" : <>Annuel <em>-{save} %</em></>}
                </button>
              ))}
            </div>
          )}
          <div className="tn-plans" role="radiogroup" aria-label="Formule">
            {options.filter((o) => o.period === cur.period).map((o) => {
              const on = o.key === sel;
              return (
                <button key={o.key} type="button" role="radio" aria-checked={on} className={`tn-plan${on ? " on" : ""}`} onClick={() => setSel(o.key)}>
                  <span className="tn-r"><span className="tn-dot" aria-hidden="true" /><b>{o.title}</b>{!on && <span className="tn-p">{o.price} <small>{o.suffix}</small></span>}</span>
                  {on && (
                    <>
                      <span className="tn-price"><span className="big">{o.price}</span><small>{o.suffix}</small>{o.save && <em>{o.save}</em>}</span>
                      {o.then && <span className="tn-eq">{o.then}</span>}
                      <span className="tn-perks">{(summary[o.offer] ?? []).map((p) => <span key={p}><i aria-hidden="true">✓</i>{p}</span>)}</span>
                    </>
                  )}
                </button>
              );
            })}
          </div>
        </div>
        {know}
      </div>

      <aside className="tn-sum">
        <div className="tn-your"><b>{cur.name}</b>{options.length > 1 && <button type="button" onClick={() => go(false)}>Changer</button>}</div>
        <div className="tn-tot">
          <span>{promoCode ? "Avant code promo" : "À payer aujourd'hui"}</span>
          <span className="big">{cur.old && <s>{cur.old}</s>}{cur.amount}</span>
        </div>
        {cur.then && <p className="tn-then">{cur.then}</p>}
        {applied ? (
          <p className="tn-applied"><span>Code <b>{applied}</b>{promoCode ? " : le montant remisé s'affiche ci-dessous." : " appliqué."}</span><a href={here}>Retirer</a></p>
        ) : open ? (
          <form className="tn-code" action="/abonnement/choix">
            <input type="hidden" name="offre" value={cur.offer} />
            <input type="hidden" name="periode" value={cur.period} />
            <input name="code" aria-label="Code promo" defaultValue={code} placeholder="Code promo" autoComplete="off" autoCapitalize="characters" autoFocus={!codeError} required />
            <button>Appliquer</button>
            {codeError && <p className="pay-err" role="alert">{codeError}</p>}
          </form>
        ) : (
          <button type="button" className="tn-promo" onClick={() => setOpen(true)}>Ajouter un code promo</button>
        )}
        <div className="tn-pay">
          {err ? <p className="pay-err">{err}</p>
            : ch ? <WhopPay key={ch} ch={ch} email={email} returnUrl={returnUrl} promo={cur.promo} />
            : <p className="tn-wait">Préparation du paiement sécurisé…</p>}
        </div>
        <p className="tn-sec">🔒 Paiement sécurisé par Whop</p>
      </aside>

      <div className="tn-bar">
        <span><small>{promoCode ? "Avant code promo" : "À payer aujourd'hui"}</small><b>{cur.amount}</b></span>
        <button type="button" onClick={() => go(true)}>Continuer<i aria-hidden="true">→</i></button>
      </div>
    </div>
  );
}
