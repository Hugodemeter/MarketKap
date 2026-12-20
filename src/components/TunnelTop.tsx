import Link from "next/link";

const STEPS = ["Offre", "Options et paiement", "Ton compte"];

/** Barre du tunnel de paiement : logo + étapes (1 Offre, 2 Options et paiement, 3 Ton compte). */
export function TunnelTop({ step }: { step: 1 | 2 | 3 }) {
  return (
    <header className="tn-top">
      <Link className="pbrand" href="/"><img className="pb-logo" src="/brand/mk-logo.png" alt="" width={28} height={28} />Market<b>Kap</b></Link>
      <ol className="tn-steps">
        {STEPS.map((s, i) => (
          <li key={s} className={i + 1 < step ? "done" : i + 1 === step ? "on" : ""}><i>{i + 1 < step ? "✓" : i + 1}</i><span>{s}</span></li>
        ))}
      </ol>
    </header>
  );
}
