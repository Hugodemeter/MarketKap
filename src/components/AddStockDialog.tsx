"use client";
import { useCallback, useRef, useState } from "react";
import { TransactionForm } from "./TransactionForm";
import { closeToTop, openModal } from "@/lib/modal";

/** Bouton « Ajouter une action » qui ouvre la saisie dans une fenêtre (popup). */
export function AddStockDialog({ portfolios, label = "+ Ajouter une action", symbol, name, currency, defaultPrice, className = "btn acc", children }: { portfolios: { id: string; name: string }[]; label?: string; className?: string; children?: React.ReactNode; symbol?: string; name?: string; currency?: string; defaultPrice?: number }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [n, setN] = useState(0); // formulaire neuf à chaque ouverture
  const close = useCallback(() => ref.current?.close(), []);
  const done = useCallback(() => setTimeout(() => closeToTop(ref.current), 900), []);
  return (
    <>
      <button type="button" className={className} onClick={() => { setN((x) => x + 1); openModal(ref.current); }}>{children ?? label}</button>
      <dialog ref={ref} className="modal" aria-labelledby="add-title" onClick={(e) => { if (e.target === ref.current) close(); }}>
        <div className="modal-in">
          <div className="phd"><h2 id="add-title">{name ? `Ajouter ${name}` : "Ajouter une action"}</h2><button type="button" className="x" onClick={close} aria-label="Fermer">✕</button></div>
          {portfolios.length ? <TransactionForm key={n} portfolios={portfolios} symbol={symbol} currency={currency} defaultPrice={defaultPrice} onDone={done} /> : <p className="mute">Créez d&apos;abord un portefeuille.</p>}
        </div>
      </dialog>
    </>
  );
}
