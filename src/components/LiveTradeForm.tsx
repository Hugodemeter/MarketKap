"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { addLiveTrade, type FormState } from "@/lib/actions";
import { SearchBox } from "./SearchBox";

/** Publication d'un achat ou d'une vente de notre portefeuille (conseiller). Sans date ni frais : l'heure est celle de la publication. */
export function LiveTradeForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(addLiveTrade, undefined);
  const [sym, setSym] = useState("");
  const [cur, setCur] = useState("");
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [round, setRound] = useState(0);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state?.ok) { form.current?.reset(); setSym(""); setCur(""); setRound((r) => r + 1); } }, [state]);
  return (
    <form ref={form} action={action} className="stackv lv-form" style={{ gap: 12 }}>
      <div className="lv-sides" role="radiogroup" aria-label="Sens">
        {(["buy", "sell"] as const).map((s) => (
          <button type="button" key={s} role="radio" aria-checked={side === s} className={side === s ? `on ${s}` : ""} onClick={() => setSide(s)}>{s === "buy" ? "Achat" : "Vente"}</button>
        ))}
      </div>
      <input type="hidden" name="side" value={side} />
      <div className="field"><span>Action ou ETF {sym && <b style={{ color: "var(--ink)" }}>· {sym}</b>}</span><SearchBox key={round} id="live-search" placeholder="Rechercher" onPick={(h) => { setSym(h.symbol); setCur(h.currency); }} /></div>
      <input type="hidden" name="symbol" value={sym} />
      <div className="row">
        <label>Quantité<input name="quantity" id="live-qty" type="number" min="0" step="any" required /></label>
        <label>Prix d&apos;exécution{cur && ` (${cur})`}<input placeholder="Vide : cours actuel" name="price" id="live-price" type="number" min="0" step="any" /></label>
      </div>
      <label className="field">Commentaire pour les clients <small className="mute">(facultatif)</small><textarea name="note" id="live-note" rows={2} maxLength={600} placeholder="Pourquoi ce mouvement, en une ou deux phrases" /></label>
      <button className="acc" disabled={pending || !sym}>{pending ? "Publication…" : side === "buy" ? "Publier l'achat" : "Publier la vente"}</button>
      {state?.error && <p className="err" role="alert">{state.error}</p>}
      {state?.ok && <p className="sm up" role="status">Publié : les clients Premium sont prévenus dans l&apos;app.</p>}
    </form>
  );
}
