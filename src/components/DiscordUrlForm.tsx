"use client";

import { useActionState } from "react";
import { setDiscordUrl } from "@/lib/actions";

/** Admin : lien du bouton « Rejoindre sur Discord » (page de l'app Discord dans Whop). */
export function DiscordUrlForm({ url }: { url: string }) {
  const [state, run, pending] = useActionState(setDiscordUrl, undefined);
  return (
    <form action={run} className="adm-code adm-url">
      <input key={url} name="url" type="url" defaultValue={url} placeholder="https://whop.com/…" aria-label="Lien du Discord" autoComplete="off" />
      <button className="pill-btn dark" disabled={pending}>{pending ? "Enregistrement…" : "Enregistrer"}</button>
      {url && <a className="pill-btn" href={url} target="_blank" rel="noopener noreferrer">Tester le lien</a>}
      {state?.error && <small className="dn" role="alert">{state.error}</small>}
      {state?.ok && <small className="up">✓ Enregistré</small>}
    </form>
  );
}
