"use client";
import Link from "next/link";
import { useActionState } from "react";
import { login, signup, type FormState } from "@/lib/actions";

export function AuthForm({ mode, plan }: { mode: "login" | "signup"; plan?: { id: string; name: string; period: string; price: string } }) {
  const [state, action, pending] = useActionState<FormState, FormData>(mode === "login" ? login : signup, undefined);
  const isUp = mode === "signup";
  return (
    <form action={action} className="panel auth">
      <h1 style={{ fontSize: 32 }}>{isUp ? "Créer un compte" : "Connexion"}</h1>
      {isUp && plan && (
        <div className="auth-plan">
          <span>Formule <b>{plan.name}</b></span><b>{plan.price}</b>
          <input type="hidden" name="offre" value={plan.id} /><input type="hidden" name="periode" value={plan.period} />
        </div>
      )}
      {isUp && <label className="field">Nom<input name="name" id="au-name" autoComplete="name" required /></label>}
      <label className="field">E-mail<input name="email" id="au-email" type="email" autoComplete="email" required /></label>
      {isUp && <label className="field">Téléphone <span className="mute sm">(facultatif)</span><input name="phone" id="au-phone" type="tel" autoComplete="tel" maxLength={30} /></label>}
      <label className="field">Mot de passe<input name="password" id="au-pw" type="password" autoComplete={isUp ? "new-password" : "current-password"} minLength={isUp ? 8 : undefined} required /></label>
      {state?.error && <p className="err" role="alert">{state.error}</p>}
      <button className="acc" disabled={pending}>{pending ? "Patientez…" : isUp ? (plan ? "Créer mon compte et passer Premium" : "Créer mon compte") : "Se connecter"}</button>
      <p className="sm mute" style={{ margin: 0 }}>
        {isUp ? <>Déjà inscrit ? <Link href="/connexion">Se connecter</Link></> : <>Pas encore de compte ? <Link href="/inscription">Créer un compte</Link></>}
      </p>
    </form>
  );
}
