"use client";

import { useActionState } from "react";
import { signupAfterPayment } from "@/lib/actions";
import { PhoneField } from "./PhoneField";

/** Création du compte après paiement : e-mail du paiement (verrouillé s'il est connu), prénom, téléphone, mot de passe. */
export function AfterPayForm({ email, refId }: { email: string; refId: string }) {
  const [state, action, pending] = useActionState(signupAfterPayment, undefined);
  return (
    <form action={action} className="tn-form">
      <input type="hidden" name="ref" value={refId} />
      <label className="field">E-mail{email ? " utilisé pour le paiement" : ""}
        <input name="email" type="email" autoComplete="email" required defaultValue={email} readOnly={!!email} />
      </label>
      <label className="field">Prénom<input name="name" autoComplete="given-name" required placeholder="Ton prénom" /></label>
      <PhoneField id="ap-phone" />
      <label className="field">Mot de passe<input name="password" type="password" autoComplete="new-password" minLength={8} required placeholder="8 caractères minimum" /></label>
      {state?.error && <p className="err" role="alert">{state.error}</p>}
      <button className="tn-btn" disabled={pending}>{pending ? "Patientez…" : "Accéder à MarketKap"}<span className="arr" aria-hidden="true">→</span></button>
    </form>
  );
}
