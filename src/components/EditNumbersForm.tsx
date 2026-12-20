"use client";
import Link from "next/link";
import { useActionState, useEffect, useRef } from "react";
import type { FormState } from "@/lib/actions";

/** Admin, page Stock Picks : formulaire en ligne (prix d'achat / PRU + objectif) avec retour visible. */
export function EditNumbersForm({ action, name, pf, currency, price, target, more }: {
  action: (s: FormState, fd: FormData) => Promise<FormState>; name: string; pf: boolean; currency: string; price: string; target: string; more?: string;
}) {
  const [state, run, pending] = useActionState(action, {} as FormState);
  const box = useRef<HTMLDetailsElement>(null);
  useEffect(() => { if (state?.ok) { const t = setTimeout(() => box.current?.removeAttribute("open"), 1200); return () => clearTimeout(t); } }, [state]);
  return (
    <details className="sl-ed" ref={box}>
      <summary className="sm mute">Modifier</summary>
      <form action={run} className="sl-ed-f">
        <b>{name}</b>
        <label>{pf ? "PRU" : "Prix d'achat"} ({currency})<input name={pf ? "pru" : "entryPrice"} inputMode="decimal" defaultValue={price} required /></label>
        <label>Objectif ({currency})<input name="targetPrice" inputMode="decimal" defaultValue={target} placeholder="Vide = aucun" /></label>
        <button className="pill-btn dark" disabled={pending}>{pending ? "Enregistrement…" : "Enregistrer"}</button>
        {state?.error && <small className="dn">{state.error}</small>}
        {state?.ok && <small className="up">✓ Enregistré</small>}
        {more && <Link className="sm mute" href={more}>Titre, date, horizon, sortie →</Link>}
        {pf && <small className="mute">Le PRU ajuste nos prix d&apos;achat de ce titre, sans alerte aux membres.</small>}
      </form>
    </details>
  );
}
