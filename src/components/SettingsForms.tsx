"use client";
import { useActionState } from "react";
import { changePassword, updateProfile, type FormState } from "@/lib/actions";

export function ProfileForm({ name, email, phone }: { name: string; email: string; phone?: string | null }) {
  const [state, action, pending] = useActionState<FormState, FormData>(updateProfile, undefined);
  return (
    <form action={action} className="set-form">
      <label className="field">Nom<input name="name" defaultValue={name} autoComplete="name" required /></label>
      <label className="field">E-mail<input name="email" type="email" defaultValue={email} autoComplete="email" required /></label>
      <label className="field">Téléphone<input name="phone" type="tel" defaultValue={phone ?? ""} autoComplete="tel" maxLength={30} /></label>
      {state?.error && <p className="err" role="alert">{state.error}</p>}
      {state?.ok && <p className="okmsg" role="status">Informations enregistrées.</p>}
      <div><button className="pill-btn dark" disabled={pending}>{pending ? "Enregistrement…" : "Enregistrer"}</button></div>
    </form>
  );
}

export function PasswordForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(changePassword, undefined);
  return (
    <form action={action} className="set-form" key={state?.ok ? "ok" : "form"}>
      <label className="field">Mot de passe actuel<input name="current" type="password" autoComplete="current-password" required /></label>
      <label className="field">Nouveau mot de passe<input name="next" type="password" autoComplete="new-password" minLength={8} required /></label>
      <label className="field">Confirmer le nouveau mot de passe<input name="confirm" type="password" autoComplete="new-password" minLength={8} required /></label>
      {state?.error && <p className="err" role="alert">{state.error}</p>}
      {state?.ok && <p className="okmsg" role="status">Mot de passe modifié. Vos autres appareils ont été déconnectés.</p>}
      <div><button className="pill-btn dark" disabled={pending}>{pending ? "Modification…" : "Changer le mot de passe"}</button></div>
    </form>
  );
}
