"use client";

import { useActionState, useState } from "react";
import { setProgrammeCode } from "@/lib/actions";

/** Admin : choisir le code du programme et copier le lien à envoyer aux clients. */
export function ProgrammeCodeForm({ code, link }: { code: string; link: string | null }) {
  const [state, run, pending] = useActionState(setProgrammeCode, undefined);
  const [copied, setCopied] = useState(false);
  return (
    <form action={run} className="adm-code">
      <input key={code} name="code" defaultValue={code} placeholder="Choisis un code" aria-label="Code du programme" autoComplete="off" />
      <button className="pill-btn dark" disabled={pending}>{pending ? "Enregistrement…" : "Enregistrer"}</button>
      {link && <button type="button" className="pill-btn" onClick={() => navigator.clipboard.writeText(link).then(() => setCopied(true))}>{copied ? "✓ Lien copié" : "Copier le lien client"}</button>}
      {state?.error && <small className="dn" role="alert">{state.error}</small>}
      {state?.ok && <small className="up">✓ Enregistré</small>}
    </form>
  );
}
