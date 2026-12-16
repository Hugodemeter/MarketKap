import { requireUser, getUser } from "@/lib/auth";
import { logout } from "@/lib/actions";
import { isAdvisor } from "@/lib/roles";
import { market } from "@/lib/market";
import { ProfileForm, PasswordForm } from "@/components/SettingsForms";

export const metadata = { title: "Paramètres" };

export default async function Settings() {
  await requireUser();
  const user = (await getUser())!;
  const parts = user.name.trim().split(/\s+/);
  const initials = ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts.at(-1)![0] : "")).toUpperCase();
  return (
    <div className="wrap set">
      <div className="set-hd">
        <span className="me-i big">{initials}</span>
        <div><h1>Paramètres</h1><p className="mute" style={{ margin: "4px 0 0" }}>{user.name} · {user.email} · {isAdvisor(user) ? "Conseiller" : "Client"}</p></div>
      </div>

      <div className="set-grid">
        <section className="panel">
          <h2>Identifiants</h2>
          <p className="mute sm">Votre nom et l&apos;adresse e-mail qui sert à vous connecter.</p>
          <ProfileForm name={user.name} email={user.email} />
        </section>

        <section className="panel">
          <h2>Mot de passe</h2>
          <p className="mute sm">8 caractères minimum. Changer le mot de passe déconnecte vos autres appareils.</p>
          <PasswordForm />
        </section>

        <section className="panel">
          <h2>Abonnement</h2>
          <div className="set-plan">
            <div><span className="mute sm">Formule actuelle</span><b>Accès de lancement</b></div>
            <span className="lc-pill" style={{ background: "#f1fbe3", color: "#2f5306" }}>Actif</span>
          </div>
          <p className="mute sm">Le paiement en ligne et la gestion de l&apos;abonnement (changement de formule, factures, résiliation) arrivent avec l&apos;ouverture des inscriptions payantes.</p>
          {market.id === "catalog" && <p className="mute sm">Version de test : 6 000 vraies actions avec cours publics gratuits. Données complètes dès l&apos;ajout de la source de données EODHD.</p>}
        </section>

        <section className="panel">
          <h2>Session</h2>
          <p className="mute sm">Vous déconnecter de MarketKap sur cet appareil.</p>
          <form action={logout}><button className="pill-btn">Se déconnecter</button></form>
        </section>
      </div>
    </div>
  );
}
