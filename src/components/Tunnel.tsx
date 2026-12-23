"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { WhopPay } from "./WhopPay";

export type TunnelOption = {
  key: string; offer: string; period: "mensuel" | "annuel"; name: string; title: string; sub: string;
  price: string; suffix: string; amount: string; old?: string; save?: string; badge?: string; perks?: string[];
  /** Formule atteignable seulement par l'interrupteur « Ajouter VIP ». */
  hidden?: boolean;
  /** Code promo Whop appliqué d'office, et phrase qui rappelle le prix ensuite. */
  promo?: string; then?: string;
  /** Prix normal, barré à côté du prix remisé quand un code ou l'offre de bienvenue s'applique. */
  was?: string;
  /** Code du programme : ouvre le lien Whop avec les mois offerts. */
  code?: string;
};

/** Tunnel de paiement, étape « Options et paiement » : upsell présélectionné à gauche, récapitulatif + formulaire Whop intégré à droite. */
export function Tunnel({ options, initial, summary, vipOf, email, returnUrl, change, know, pay = false }: {
  options: TunnelOption[]; initial: string; summary: Record<string, string[]>; vipOf: Record<string, string>;
  email?: string; returnUrl: string; change: string; know?: React.ReactNode;
  /** Téléphone : s'ouvre directement sur l'écran de paiement (après l'envoi d'un code). */
  pay?: boolean;
}) {
  const [sel, setSel] = useState(initial);
  const [chs, setChs] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  // Sur téléphone seulement : les offres d'abord, puis l'écran de paiement. L'ordinateur montre les deux côte à côte (CSS).
  const [paying, setPaying] = useState(pay);
  const pushed = useRef(false);
  useEffect(() => {
    const sync = () => { pushed.current = false; setPaying(new URLSearchParams(location.search).get("etape") === "paiement"); };
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);
  const goPay = () => {
    const u = new URL(location.href);
    u.searchParams.set("etape", "paiement");
    u.hash = "";
    history.pushState(null, "", u);
    pushed.current = true;
    setPaying(true);
    window.scrollTo(0, 0);
  };
  const goOffers = () => {
    if (pushed.current) { history.back(); return; }
    const u = new URL(location.href);
    u.searchParams.delete("etape");
    u.hash = "";
    history.replaceState(null, "", u);
    setPaying(false);
    window.scrollTo(0, 0);
  };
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

  const vipKey = vipOf[cur.key];
  const baseKey = Object.keys(vipOf).find((k) => vipOf[k] === cur.key);
  const toggleKey = vipKey ?? baseKey;
  const vipOn = !vipKey && !!baseKey;
  const strike = cur.was || cur.promo || cur.code ? cur.was ?? cur.old : undefined;

  return (
    <div className={`tn-grid${paying ? " paying" : ""}`}>
      <div className="tn-mhead">
        <button type="button" onClick={goOffers}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7" /></svg>
          Retour aux offres
        </button>
        <h1>Plus qu&apos;une étape !</h1>
        {/* Pas de prix ici : le formulaire Whop l'affiche déjà en haut (Hugo, 23/12). */}
        {cur.then && cur.code && <p className="tn-code-ok">{cur.then}</p>}
      </div>
      <div className="tn-opts" role="radiogroup" aria-label="Formule">
        {options.filter((o) => !o.hidden).map((o) => {
          const on = o.key === sel;
          const hero = !!o.badge;
          return (
            <button key={o.key} type="button" role="radio" aria-checked={on} className={`tn-opt${hero ? " hero" : ""}${on ? " on" : ""}`} onClick={() => setSel(o.key)}>
              <span className="tn-r">
                <span className="tn-dot" aria-hidden="true" />
                <span className="tn-t"><b>{o.title}</b>{!hero && o.sub && <small>{o.sub}</small>}</span>
                {hero ? <span className="tn-badge">{o.badge}</span> : <span className="tn-p">{o.was && <s>{o.was}</s>}{o.price}<small>{o.suffix}</small></span>}
              </span>
              {hero && (
                <>
                  <span className="tn-price"><span className="big">{o.price}</span>{o.old && <s>{o.old}</s>}{o.save && <span className="tn-save">{o.save}</span>}</span>
                  {o.sub && <span className="tn-eq">{o.sub}</span>}
                  {o.perks && <span className="tn-perks">{o.perks.map((p) => <span key={p}>✓ {p}</span>)}</span>}
                </>
              )}
            </button>
          );
        })}
        {/* Le formulaire du code repart de la formule choisie à l'écran. */}
        <input type="hidden" form="code" name="offre" value={cur.offer} />
        <input type="hidden" form="code" name="periode" value={cur.period} />
        {paying && <input type="hidden" form="code" name="etape" value="paiement" />}
        {know}
      </div>

      <aside className="tn-sum">
        <div className="tn-sh"><b>Récapitulatif</b><Link href={change}>Changer d&apos;offre</Link></div>
        {/* Mois offerts : les avantages sont déjà dans la carte de gauche. */}
        {!cur.code && (
          <>
            <div className="tn-k">{cur.name.toUpperCase()}</div>
            <ul>{(summary[cur.offer] ?? []).map((p) => <li key={p}>{p}</li>)}</ul>
          </>
        )}
        {toggleKey && (
          <button type="button" className="tn-add" role="switch" aria-checked={vipOn} onClick={() => setSel(toggleKey)}>
            <span><b>Ajouter VIP</b><small>+ assistant IA personnalisé</small></span>
            <span className={`tn-tg${vipOn ? " on" : ""}`} aria-hidden="true" />
          </button>
        )}
        <div className="tn-line"><span>{cur.name}</span><span>{strike && <><s>{strike}</s> </>}{cur.amount}</span></div>
        <div className="tn-tot"><span>À payer aujourd&apos;hui</span><span className="big">{cur.amount}</span></div>
        {cur.then && <p className="tn-then">{cur.then}</p>}
        <div className="tn-pay">
          {err ? <p className="pay-err">{err}</p>
            : ch ? <WhopPay key={ch} ch={ch} email={email} returnUrl={returnUrl} promo={cur.promo} />
            : <p className="tn-wait">Préparation du paiement sécurisé…</p>}
        </div>
        <p className="tn-sec">🔒 Paiement sécurisé par Whop · Carte, Apple Pay</p>
      </aside>

      <div className="tn-bar">
        <p>À payer aujourd&apos;hui<b className="big">{cur.amount}</b></p>
        <button type="button" onClick={goPay}>Continuer</button>
      </div>
    </div>
  );
}
