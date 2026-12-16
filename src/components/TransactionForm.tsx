"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { addTransaction, type FormState } from "@/lib/actions";
import { SearchBox } from "./SearchBox";

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

/** Saisie d'un achat ou d'une vente. Avec `symbol`, l'action est fixée ; sinon on la cherche. */
export function TransactionForm({ portfolios, symbol, defaultPrice }: { portfolios: { id: string; name: string }[]; symbol?: string; defaultPrice?: number }) {
  const [state, action, pending] = useActionState<FormState, FormData>(addTransaction, undefined);
  const [sym, setSym] = useState(symbol ?? "");
  const [price, setPrice] = useState(defaultPrice ? String(defaultPrice) : "");
  const form = useRef<HTMLFormElement>(null);
  const [round, setRound] = useState(0); // remonte la recherche après chaque ajout
  useEffect(() => {
    if (state?.ok) { form.current?.reset(); if (!symbol) { setSym(""); setPrice(""); setRound((r) => r + 1); } }
  }, [state, symbol]);

  return (
    <form ref={form} action={action} className="stackv" style={{ gap: 12 }}>
      <div className="row">
        {portfolios.length > 1 ? (
          <label>Portefeuille<select name="portfolioId" id="tx-pf">{portfolios.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        ) : (
          <input type="hidden" name="portfolioId" value={portfolios[0]?.id} />
        )}
        {!symbol && (
          <div className="field" style={{ flex: "2 1 220px" }}>
            <span>Action {sym && <b style={{ color: "var(--ink)" }}>· {sym}</b>}</span>
            <SearchBox key={round} id="tx-search" placeholder="Rechercher une action" onPick={async (h) => {
              setSym(h.symbol);
              const r = await fetch(`/api/quote?symbol=${encodeURIComponent(h.symbol)}`).catch(() => null);
              const q = r?.ok ? await r.json() : null;
              if (q?.price) setPrice(String(+q.price.toFixed(2)));
            }} />
          </div>
        )}
        <input type="hidden" name="symbol" value={sym} />
        <label>Opération<select name="type" id="tx-type" defaultValue="buy"><option value="buy">Achat</option><option value="sell">Vente</option></select></label>
        <label>Quantité<input name="quantity" id="tx-q" type="number" min="0" step="any" required /></label>
        <label>Prix unitaire<input name="price" id="tx-p" type="number" min="0" step="any" required value={price} onChange={(e) => setPrice(e.target.value)} /></label>
        <label>Frais<input name="fees" id="tx-f" type="number" min="0" step="any" defaultValue="0" /></label>
        <label>Date<input name="tradeDate" id="tx-d" type="date" required defaultValue={today()} max={today()} /></label>
        <button className="acc" type="submit" disabled={pending || !sym}>{pending ? "Ajout…" : "Enregistrer"}</button>
      </div>
      {state?.error && <p className="err" role="alert">{state.error}</p>}
      {state?.ok && <p className="sm up" role="status">Transaction enregistrée.</p>}
    </form>
  );
}
