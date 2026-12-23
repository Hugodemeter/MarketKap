import Link from "next/link";

const STEPS = ["Offre", "Options et paiement", "Ton compte"];
/** Sur téléphone, le paiement a son propre écran : quatre étapes, seul le nom de l'étape en cours s'affiche. */
const PHONE = ["Offre", "Options", "Paiement", "Ton compte"];

/** Barre du tunnel de paiement : logo + étapes (1 Offre, 2 Options et paiement, 3 Ton compte). */
export function TunnelTop({ step }: { step: 1 | 2 | 3 }) {
  const at = step === 3 ? 4 : step;
  return (
    <header className="tn-top">
      <Link className="pbrand" href="/"><img className="pb-logo" src="/brand/mk-logo.png" alt="" width={28} height={28} />Market<b>Kap</b></Link>
      <ol className="tn-steps">
        {STEPS.map((s, i) => (
          <li key={s} className={i + 1 < step ? "done" : i + 1 === step ? "on" : ""}><i>{i + 1 < step ? "✓" : i + 1}</i><span>{s}</span></li>
        ))}
      </ol>
      <ol className="tn-steps-m">
        {PHONE.map((s, i) => (
          <li key={s} className={i + 1 < at ? "done" : i + 1 === at ? "on" : ""}><i>{i + 1 < at ? "✓" : i + 1}</i>{i + 1 === at && <span>{s}</span>}</li>
        ))}
      </ol>
    </header>
  );
}
