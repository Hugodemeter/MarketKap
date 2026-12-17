"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { PhoneField } from "./PhoneField";
import { login, signup, type FormState } from "@/lib/actions";

export function AuthForm({ mode, plan }: { mode: "login" | "signup"; plan?: { id: string; name: string; period: string; prices: { mensuel: string; annuel: string } } }) {
  const [state, action, pending] = useActionState<FormState, FormData>(mode === "login" ? login : signup, undefined);
  const isUp = mode === "signup";
  // Champs contrôlés : après une erreur (téléphone invalide, e-mail déjà pris…), tout reste rempli, seul le message s'affiche.
  const [v, setV] = useState({ name: "", email: "", password: "" });
  const [period, setPeriod] = useState(plan?.period ?? "mensuel");
  const bind = (k: keyof typeof v) => ({ value: v[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setV((o) => ({ ...o, [k]: e.target.value })) });
  return (
    <form action={action} className="panel auth">
      <h1 style={{ fontSize: 32 }}>{isUp ? "Créer un compte" : "Connexion"}</h1>
      {isUp && plan && (
        <div className="auth-plan">
          <div className="auth-plan-top">
            <span>Formule <b>{plan.name}</b></span>
            <div className="seg sm" role="group" aria-label="Période de facturation">
              {(["mensuel", "annuel"] as const).map((k) => (
                <button key={k} type="button" aria-pressed={period === k} onClick={() => setPeriod(k)}>{k === "mensuel" ? "Mensuel" : "Annuel"}</button>
              ))}
            </div>
          </div>
          <b className="auth-plan-p">{plan.prices[period as "mensuel" | "annuel"]}</b>
          <input type="hidden" name="offre" value={plan.id} /><input type="hidden" name="periode" value={period} />
        </div>
      )}
      {isUp && <label className="field">Nom<input name="name" id="au-name" autoComplete="name" required {...bind("name")} /></label>}
      <label className="field">E-mail<input name="email" id="au-email" type="email" autoComplete="email" required {...bind("email")} /></label>
      {isUp && <PhoneField />}
      <label className="field">Mot de passe<input name="password" id="au-pw" type="password" autoComplete={isUp ? "new-password" : "current-password"} minLength={isUp ? 8 : undefined} required {...bind("password")} /></label>
      {state?.error && <p className="err" role="alert">{state.error}</p>}
      <button className="acc" disabled={pending}>{pending ? "Patientez…" : isUp ? (plan ? `Créer mon compte et passer ${plan.name}` : "Créer mon compte") : "Se connecter"}</button>
      <p className="sm mute" style={{ margin: 0 }}>
        {isUp ? <>Déjà inscrit ? <Link href="/connexion">Se connecter</Link></> : <>Pas encore de compte ? <Link href="/inscription">Créer un compte</Link></>}
      </p>
    </form>
  );
}
