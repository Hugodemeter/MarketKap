"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { createCall, type FormState } from "@/lib/actions";
import { SearchBox } from "./SearchBox";
import { PICK_YEAR } from "@/lib/offers";

/** Publication d’un stock pick par le conseiller : action, objectif de cours (obligatoire), horizon, idées pour la note. */
export function CallForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(createCall, undefined);
  const [sym, setSym] = useState("");
  const [cur, setCur] = useState("");
  const [round, setRound] = useState(0);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state?.ok) { form.current?.reset(); setSym(""); setCur(""); setRound((r) => r + 1); } }, [state]);
  return (
    <form ref={form} action={action} className="stackv" style={{ gap: 12 }}>
      <div className="field"><span>Action {sym && <b style={{ color: "var(--ink)" }}>· {sym}</b>}</span><SearchBox key={round} id="call-search" placeholder="Rechercher l'action" onPick={(h) => { setSym(h.symbol); setCur(h.currency); }} /></div>
      <input type="hidden" name="symbol" value={sym} />
      <div className="row">
        <label>Objectif de cours{cur && ` (${cur})`}<input name="targetPrice" id="call-target" type="number" min="0" step="any" required placeholder="ex. 35" /></label>
        <label>Horizon<select name="horizon" id="call-horizon" defaultValue="12 à 24 mois"><option>12 mois</option><option>18 mois</option><option>24 mois</option><option>12 à 24 mois</option></select></label>
      </div>
      <p className="mute sm" style={{ margin: 0 }}>Titre automatique : « {sym ? sym.split(".")[0] : "ACTION"} - Objectif : $XXX ». La note de recherche complète (thèse, marché, fondamentaux, objectif, risques, verdict, sources) est rédigée juste après la publication, en 2 à 4 minutes.</p>
      <label className="field">Nos idées <small className="mute">(facultatif)</small><textarea name="thesis" id="call-thesis" placeholder="Quelques points que la note doit vérifier et intégrer (contrat récent, catalyseur, angle de la thèse…)." /></label>
      {state?.needPrice && <label className="field">Cours d&apos;entrée{cur && ` (${cur})`}<input name="entryPrice" id="call-entry" type="number" min="0" step="any" required autoFocus /></label>}
      <label className="row sm" style={{ alignItems: "center", gap: 8 }}><input type="checkbox" name="pickYear" value="1" style={{ width: "auto" }} />En faire notre #1 stock pick pour {PICK_YEAR}</label>
      <button className="acc" disabled={pending || !sym}>{pending ? "Publication…" : "Publier le stock pick"}</button>
      {state?.error && <p className="err" role="alert">{state.error}</p>}
      {state?.ok && <p className="sm up" role="status">Stock pick publié : vos clients Premium le voient maintenant. La note de recherche sera prête dans 2 à 4 minutes.</p>}
    </form>
  );
}
