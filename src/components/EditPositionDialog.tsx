"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { editPosition, type FormState } from "@/lib/actions";
import { Logo } from "./Logo";
import { openModal } from "@/lib/modal";

/** Bouton « Modifier » d'une position : popup pré-remplie avec la quantité et le prix d'achat moyen. */
export function EditPositionDialog({ portfolioId, symbol, name, logo, quantity, avgCost, currency, save }: { portfolioId?: string; symbol: string; name: string; logo?: string; quantity: number; avgCost: number; currency: string; save?: (s: FormState, fd: FormData) => Promise<FormState> }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [qty, setQty] = useState(String(quantity));
  const [price, setPrice] = useState(String(+avgCost.toFixed(4)));
  const [state, action, pending] = useActionState<FormState, FormData>(save ?? editPosition.bind(null, portfolioId ?? "", symbol), undefined);
  const open = () => { setQty(String(quantity)); setPrice(String(+avgCost.toFixed(4))); openModal(ref.current); };
  useEffect(() => { if (state?.ok) { const t = setTimeout(() => ref.current?.close(), 700); return () => clearTimeout(t); } }, [state]);
  return (
    <>
      <button type="button" className="x edit" onClick={open} aria-label={`Modifier la position ${symbol}`}>Modifier</button>
      <dialog ref={ref} className="modal" aria-labelledby={`edit-${symbol}`} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}>
        <div className="modal-in">
          <div className="phd">
            <span className="withlogo"><Logo symbol={symbol} name={name} src={logo} size={40} /><span><h2 id={`edit-${symbol}`} style={{ margin: 0 }}>Modifier {name}</h2><small className="mute">{symbol}</small></span></span>
            <button type="button" className="x" onClick={() => ref.current?.close()} aria-label="Fermer">✕</button>
          </div>
          <form action={action} className="stackv" style={{ gap: 14 }}>
            <div className="row">
              <label>Nombre d&apos;actions<input name="quantity" type="number" min="0" step="any" inputMode="decimal" required value={qty} onChange={(e) => setQty(e.target.value)} /></label>
              <label>Prix d&apos;achat moyen ({currency})<input name="price" type="number" min="0" step="any" inputMode="decimal" required value={price} onChange={(e) => setPrice(e.target.value)} /></label>
              <button className="acc" type="submit" disabled={pending} style={{ flex: "0 0 auto" }}>{pending ? "Enregistrement…" : "Enregistrer"}</button>
            </div>
            {state?.error && <p className="err" role="alert">{state.error}</p>}
            {state?.ok && <p className="sm up" role="status">Position mise à jour.</p>}
            <p className="note" style={{ margin: 0 }}>La position est enregistrée comme un achat unique à ce prix ; son historique de transactions est remplacé.</p>
          </form>
        </div>
      </dialog>
    </>
  );
}
