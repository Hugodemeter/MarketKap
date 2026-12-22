"use client";
import { useActionState, useEffect, useRef } from "react";
import { createPortfolio, deletePortfolio, renamePortfolio, type FormState } from "@/lib/actions";
import { openModal } from "@/lib/modal";

function NameDialog({ label, title, initial, act }: { label: string; title: string; initial?: string; act: (s: FormState, fd: FormData) => Promise<FormState> }) {
  const dlg = useRef<HTMLDialogElement>(null);
  const [state, action, pending] = useActionState(act, undefined);
  useEffect(() => { if (state?.ok) dlg.current?.close(); }, [state]);
  return (
    <>
      <button className={initial ? "x" : "ghost"} onClick={() => dlg.current?.showModal()}>{label}</button>
      <dialog ref={dlg} className="dlg">
        <form action={action}>
          <h2 style={{ margin: 0 }}>{title}</h2>
          <input name="name" defaultValue={initial} required maxLength={60} autoFocus aria-label="Nom du portefeuille" />
          {state?.error && <p className="err">{state.error}</p>}
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <button type="button" className="ghost" onClick={() => dlg.current?.close()}>Annuler</button>
            <button className="acc" disabled={pending}>Valider</button>
          </div>
        </form>
      </dialog>
    </>
  );
}

export function NewPortfolioButton() {
  return <NameDialog label="Nouveau portefeuille" title="Nouveau portefeuille" act={createPortfolio} />;
}

export function PortfolioMenu({ id, name }: { id: string; name: string }) {
  const del = useRef<HTMLDialogElement>(null);
  return (
    <>
      <NameDialog label="Renommer" title="Renommer le portefeuille" initial={name} act={renamePortfolio.bind(null, id)} />
      <button className="x" onClick={() => openModal(del.current)}>Supprimer</button>
      <dialog ref={del} className="dlg">
        <form action={deletePortfolio.bind(null, id)}>
          <h2 style={{ margin: 0 }}>Supprimer « {name} » ?</h2>
          <p style={{ margin: 0 }} className="mute">Le portefeuille et toutes ses transactions seront effacés définitivement.</p>
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <button type="button" className="ghost" onClick={() => del.current?.close()}>Annuler</button>
            <button className="acc">Supprimer</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
