import Link from "next/link";
import { LEGAL } from "@/lib/legal";

/** Mise en page commune des pages légales (CGV, mentions légales, confidentialité). */
export function LegalDoc({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <article className="legal">
      <h1>{title}</h1>
      <p className="mute sm">Dernière mise à jour : {LEGAL.updated}</p>
      {children}
      <p className="legal-nav"><Link href="/cgv">CGV</Link> · <Link href="/mentions-legales">Mentions légales</Link> · <Link href="/confidentialite">Confidentialité</Link></p>
    </article>
  );
}
