import { requireUser, getUser } from "@/lib/auth";
import { billingEnabled, isPremium, subscribed } from "@/lib/billing";
import { PREMIUM, VIP, euro } from "@/lib/offers";
import { logout, setLiveEmail } from "@/lib/actions";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { emailEnabled } from "@/lib/notify";
import { NotifyButton } from "@/components/LiveWatcher";
import { isAdvisor } from "@/lib/roles";
import { market } from "@/lib/market";
import { ProfileForm, PasswordForm } from "@/components/SettingsForms";

export const metadata = { title: "Paramètres" };

export default async function Settings() {
  await requireUser();
  const user = (await getUser())!;
  const premium = isPremium(user), paid = subscribed(user);
  const subLabel = ({ active: "Actif", trialing: "Essai", past_due: "Paiement en retard", canceled: "Résilié" } as Record<string, string>)[user.subStatus ?? ""] ?? "Inactif";
  const parts = user.name.trim().split(/\s+/);
  const initials = ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts.at(-1)![0] : "")).toUpperCase();
  const [pref] = premium ? await (await getDb()).select({ liveEmail: schema.users.liveEmail }).from(schema.users).where(eq(schema.users.id, user.id)).catch(() => []) : [];
  const mailOn = pref?.liveEmail ?? true;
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
          <ProfileForm name={user.name} email={user.email} phone={user.phone} />
        </section>

        <section className="panel">
          <h2>Mot de passe</h2>
          <p className="mute sm">8 caractères minimum. Changer le mot de passe déconnecte vos autres appareils.</p>
          <PasswordForm />
        </section>

        <section className="panel">
          <h2>Abonnement</h2>
          <div className="set-plan">
            <div><span className="mute sm">Formule actuelle</span><b>{paid ? (user.plan === "vip" ? `VIP · ${user.planPeriod === "annuel" ? `${euro(VIP.yearly)} / an` : `${euro(VIP.monthly)} / mois`}` : `Premium · ${user.planPeriod === "annuel" ? `${euro(PREMIUM.yearly)} / an` : `${euro(PREMIUM.monthly)} / mois`}`) : user.premiumGranted ? "Premium offert" : premium ? "Premium (accès conseiller)" : "Gratuit"}</b></div>
            {user.subStatus && <span className="lc-pill" style={{ background: "#f7f7f7", color: "#464646" }}>{subLabel}</span>}
          </div>
          {user.currentPeriodEnd && paid && <p className="mute sm">Prochain renouvellement le {user.currentPeriodEnd.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}.</p>}
          <div className="sub-act">
            {user.stripeCustomerId && <a className="pill-btn" href="/abonnement/portail">Gérer mon abonnement</a>}
            {!premium && <a className="pill-btn dark" href="/abonnement">Passer Premium</a>}
          </div>
          {!billingEnabled() && <p className="mute sm">Le paiement en ligne s&apos;ouvre dès que Stripe est configuré.</p>}
          {market.id === "catalog" && <p className="mute sm">Version de test : 8 000 vraies actions et 18 000 ETF avec cours publics gratuits. Données complètes dès l&apos;ajout de la source de données EODHD.</p>}
        </section>

        {premium && (
          <section className="panel" id="alertes">
            <h2>Alertes de notre portefeuille</h2>
            <p className="mute sm">Soyez prévenu à chaque achat ou vente que nous publions, même quand MarketKap est fermé.</p>
            <div className="set-alert">
              <div><b>Notifications sur cet appareil</b><span className="mute sm">Téléphone ou ordinateur. À activer sur chaque appareil.</span></div>
              <NotifyButton />
            </div>
            <div className="set-alert">
              <div><b>E-mail</b><span className="mute sm">{mailOn ? `Activé, à ${user.email}` : "Désactivé"}{!emailEnabled() && isAdvisor(user) ? " · envoi pas encore configuré (RESEND_API_KEY et EMAIL_FROM)" : ""}</span></div>
              <form action={setLiveEmail.bind(null, !mailOn)}><button className="pill-btn">{mailOn ? "Désactiver" : "Activer"}</button></form>
            </div>
          </section>
        )}

        <section className="panel">
          <h2>Session</h2>
          <p className="mute sm">Vous déconnecter de MarketKap sur cet appareil.</p>
          <form action={logout}><button className="pill-btn">Se déconnecter</button></form>
        </section>
      </div>
    </div>
  );
}
