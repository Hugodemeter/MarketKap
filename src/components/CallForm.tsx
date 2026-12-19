"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { createCall, type FormState } from "@/lib/actions";
import { SearchBox } from "./SearchBox";
import { PICK_YEAR } from "@/lib/offers";

/** Publication d’un stock pick par le conseiller : action, thèse en une phrase, prix cible. */
export function CallForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(createCall, undefined);
  const [sym, setSym] = useState("");
  const [round, setRound] = useState(0);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state?.ok) { form.current?.reset(); setSym(""); setRound((r) => r + 1); } }, [state]);
  return (
    <form ref={form} action={action} className="stackv" style={{ gap: 12 }}>
      <div className="field"><span>Action {sym && <b style={{ color: "var(--ink)" }}>· {sym}</b>}</span><SearchBox key={round} id="call-search" placeholder="Rechercher l'action" onPick={(h) => setSym(h.symbol)} /></div>
      <input type="hidden" name="symbol" value={sym} />
      <label className="field">Titre <small className="mute">(facultatif)</small><input name="title" id="call-title" placeholder="Vide : l'IA propose un titre" maxLength={120} /></label>
      <label className="field">Thèse <small className="mute">(facultatif)</small><textarea name="thesis" id="call-thesis" placeholder="Vide : l'IA rédige la thèse, l'avis, les risques et les opportunités à partir des comptes. Vous pouvez aussi noter quelques idées : l'IA s'en servira." /></label>
      <div className="row">
        <label>Prix cible<input name="targetPrice" id="call-target" type="number" min="0" step="any" required /></label>
        <label>Horizon<select name="horizon" id="call-horizon" defaultValue="12 mois"><option>6 mois</option><option>12 mois</option><option>18 mois</option><option>24 mois</option></select></label>
      </div>
      {state?.needPrice && <label className="field">Cours d&apos;entrée<input name="entryPrice" id="call-entry" type="number" min="0" step="any" required autoFocus /></label>}
      <label className="row sm" style={{ alignItems: "center", gap: 8 }}><input type="checkbox" name="pickYear" value="1" style={{ width: "auto" }} />En faire notre #1 stock pick pour {PICK_YEAR}</label>
      <button className="acc" disabled={pending || !sym}>{pending ? "Analyse et publication… (jusqu'à 4 min)" : "Publier le stock pick"}</button>
      {state?.error && <p className="err" role="alert">{state.error}</p>}
      {state?.ok && <p className="sm up" role="status">Stock pick publié : vos clients Premium le voient maintenant.</p>}
    </form>
  );
}
