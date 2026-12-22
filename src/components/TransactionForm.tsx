"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { addTransaction, type FormState } from "@/lib/actions";
import { SearchBox } from "./SearchBox";

/** Saisie d'un achat ou d'une vente, au cours du jour par défaut. Avec `symbol`, l'action est fixée ; sinon on la cherche. */
export function TransactionForm({ portfolios, symbol, currency, defaultPrice, onDone }: { portfolios: { id: string; name: string }[]; symbol?: string; currency?: string; defaultPrice?: number; onDone?: () => void }) {
  const [state, action, pending] = useActionState<FormState, FormData>(addTransaction, undefined);
  const [sym, setSym] = useState(symbol ?? "");
  const [cur, setCur] = useState(currency ?? ""); // devise de cotation : celle de l'ordre passé chez le courtier
  const [query, setQuery] = useState("");
  const [price, setPrice] = useState(defaultPrice ? String(defaultPrice) : "");
  // Champs contrôlés : React vide les champs libres après chaque envoi, même en cas d'erreur.
  const [qty, setQty] = useState("");
  const [type, setType] = useState("buy");
  const form = useRef<HTMLFormElement>(null);
  const [round, setRound] = useState(0); // remonte la recherche après chaque ajout
  useEffect(() => {
    if (!state?.ok) return;
    form.current?.reset();
    setQty("");
    if (!symbol) { setSym(""); setCur(""); setQuery(""); setPrice(""); setRound((r) => r + 1); }
    onDone?.();
  }, [state, symbol, onDone]);

  return (
    <form ref={form} action={action} className="stackv" style={{ gap: 14 }}>
      {portfolios.length > 1 ? (
        <label className="field">Portefeuille<select name="portfolioId" id="tx-pf">{portfolios.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      ) : (
        <input type="hidden" name="portfolioId" value={portfolios[0]?.id} />
      )}
      {!symbol && (
        <div className="field">
          <span>Action {sym && <b style={{ color: "var(--ink)" }}>· {sym}</b>}</span>
          <SearchBox key={round} id="tx-search" placeholder="Nom ou symbole de l'action" onQuery={(q) => { setQuery(q); setSym(""); setCur(""); }} onPick={async (h) => {
            setSym(h.symbol);
            setCur(h.currency);
            const r = await fetch(`/api/quote?symbol=${encodeURIComponent(h.symbol)}`).catch(() => null);
            const q = r?.ok ? await r.json() : null;
            if (q?.price) setPrice(String(+q.price.toFixed(2)));
          }} />
        </div>
      )}
      <input type="hidden" name="symbol" value={sym} />
      <input type="hidden" name="query" value={query} />
      <div className="row">
        <label>Opération<select name="type" id="tx-type" value={type} onChange={(e) => setType(e.target.value)}><option value="buy">Achat</option><option value="sell">Vente</option></select></label>
        <label>Quantité<input name="quantity" id="tx-q" type="number" min="0" step="any" inputMode="decimal" required value={qty} onChange={(e) => setQty(e.target.value)} /></label>
        <label>Prix unitaire{cur && ` (${cur})`}<input name="price" id="tx-p" type="number" min="0" step="any" inputMode="decimal" placeholder="Cours du jour" value={price} onChange={(e) => setPrice(e.target.value)} /></label>
        <button className="acc" type="submit" disabled={pending} style={{ flex: "0 0 auto" }}>{pending ? "Ajout…" : "Enregistrer"}</button>
      </div>
      {state?.error && <p className="err" role="alert">{state.error}</p>}
      {state?.ok && <p className="sm up" role="status">Transaction enregistrée.</p>}
    </form>
  );
}
