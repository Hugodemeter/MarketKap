"use client";
import { useRef } from "react";
import { LiveTradeForm } from "./LiveTradeForm";
import { openModal } from "@/lib/modal";

/** « + Ajouter » de l'admin de Notre portefeuille : même geste que chez un client, ouvre la publication d'un achat ou d'une vente. */
export function AddLiveTradeDialog() {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" className="acc" onClick={() => openModal(ref.current)}>+ Ajouter</button>
      <dialog ref={ref} className="modal" aria-labelledby="add-live" onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}>
        <div className="modal-in">
          <div className="phd"><h2 id="add-live" style={{ margin: 0 }}>Achat ou vente</h2><button type="button" className="x" onClick={() => ref.current?.close()} aria-label="Fermer">✕</button></div>
          <p className="mute sm" style={{ marginTop: 0 }}>Publié tout de suite dans Notre portefeuille, avec une alerte aux clients Premium.</p>
          <LiveTradeForm />
        </div>
      </dialog>
    </>
  );
}
