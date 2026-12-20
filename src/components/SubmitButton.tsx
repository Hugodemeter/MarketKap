"use client";
import { useFormStatus } from "react-dom";

/** Bouton d'envoi qui affiche un texte d'attente pendant l'action serveur. */
export function SubmitButton({ children, pending, className }: { children: React.ReactNode; pending: string; className?: string }) {
  const s = useFormStatus();
  return <button className={className} disabled={s.pending}>{s.pending ? pending : children}</button>;
}
