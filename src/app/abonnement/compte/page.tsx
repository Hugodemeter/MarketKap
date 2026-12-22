import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { findOffer, subscribed } from "@/lib/billing";
import { euro } from "@/lib/offers";
import { frDate } from "@/lib/programme";
import { WHOP_REF_COOKIE, claimWhopRef, whopRefInfo } from "@/lib/whop";
import { AfterPayForm } from "@/components/AfterPayForm";
import { TunnelTop } from "@/components/TunnelTop";

export const metadata = { title: "Ton accès" };
export const dynamic = "force-dynamic";

/** Dernière étape du tunnel : le paiement est fait, le client crée son accès (e-mail du paiement prérempli). */
export default async function Compte({ searchParams }: { searchParams: Promise<{ ref?: string }> }) {
  const q = await searchParams;
  const jar = await cookies();
  const raw = q.ref ?? jar.get(WHOP_REF_COOKIE)?.value ?? "";
  const ref = /^[a-f0-9]{32}$/.test(raw) ? raw : "";
  const user = await getUser();
  if (user) {
    // Déjà connecté (paiement fait depuis l'app) : on rattache et on ouvre l'app.
    if (ref && !subscribed(user)) await claimWhopRef(ref, user.id);
    redirect("/abonnement/merci?whop=1");
  }
  const info = ref ? await whopRefInfo(ref) : null;
  const o = findOffer(info?.offer ?? null);
  const trial = info?.status === "trialing";
  const label = o && trial ? `${o.name} offert${info?.end ? ` jusqu'au ${frDate(info.end)}` : ""}` : o ? `${o.name} ${info?.period === "annuel" ? "Annuel" : "Mensuel"} · ${euro(info?.period === "annuel" ? o.yearly : o.monthly)}` : null;
  return (
    <div className="tn">
      <TunnelTop step={3} />
      <div className="tn-wrap">
        <div className="tn-card">
          <span className={`tn-ok${info ? "" : " wait"}`}>{info ? (trial ? "✓ Mois offerts activés" : "✓ Paiement confirmé") : "Paiement en cours de confirmation"}</span>
          {label && <div className="tn-pkg"><div><small>Ton abonnement</small><b>{label}</b></div><span>Actif</span></div>}
          <h1>Dernière étape : <span className="tn-blue">ton accès</span>.</h1>
          <p className="mute" style={{ margin: 0 }}>Choisis ton mot de passe pour ouvrir MarketKap.{!info && " Ton abonnement se rattache tout seul à ton compte dès que Whop confirme le paiement."}</p>
          <AfterPayForm email={info?.email ?? ""} refId={ref} />
          <p className="tn-legal">Ton reçu de paiement t&apos;a été envoyé par e-mail. Déjà un compte ? <a href="/connexion">Se connecter</a> : ton abonnement y sera rattaché.</p>
        </div>
      </div>
    </div>
  );
}
