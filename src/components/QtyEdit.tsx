"use client";
import { useActionState, useEffect, useState } from "react";
import { setQuantity, type FormState } from "@/lib/actions";

/** Quantité d'une position, modifiable sur place (clic, saisie, Entrée). */
export function QtyEdit({ portfolioId, symbol, quantity, label }: { portfolioId: string; symbol: string; quantity: number; label: string }) {
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState(String(quantity));
  const [state, action, pending] = useActionState<FormState, FormData>(setQuantity.bind(null, portfolioId, symbol), undefined);
  useEffect(() => { if (state?.ok) setEdit(false); }, [state]);
  useEffect(() => { setV(String(quantity)); }, [quantity]);
  if (!edit) {
    return <button type="button" className="qty" onClick={() => setEdit(true)} title="Modifier la quantité" aria-label={`Modifier la quantité de ${symbol}`}>{label} <span aria-hidden="true">✎</span></button>;
  }
  return (
    <form action={action} className="qtyf">
      <input name="quantity" type="number" min="0" step="any" inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} autoFocus aria-label={`Nouvelle quantité de ${symbol}`} onKeyDown={(e) => { if (e.key === "Escape") setEdit(false); }} />
      <button className="acc" disabled={pending} aria-label="Valider">{pending ? "…" : "✓"}</button>
      {state?.error && <span className="err sm">{state.error}</span>}
    </form>
  );
}
