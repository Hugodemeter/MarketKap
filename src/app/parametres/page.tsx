import Link from "next/link";
import { Suspense } from "react";
import { requireUser, getUser } from "@/lib/auth";
import { billingEnabled, isPremium, subscribed } from "@/lib/billing";
import { whopEnabled } from "@/lib/whop";
import { PREMIUM, VIP, euro } from "@/lib/offers";
import { logout, setLiveEmail } from "@/lib/actions";
import { eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { emailEnabled } from "@/lib/notify";
import { NotifyButton, PushState } from "@/components/LiveWatcher";
import { isAdvisor } from "@/lib/roles";
import { market } from "@/lib/market";
import { portfolioStats } from "@/lib/stats";
import { pct } from "@/lib/format";
import { Icon } from "@/components/Icon";
import { ProfileForm, PasswordForm } from "@/components/SettingsForms";

export const metadata = { title: "Paramètres" };

/** Sur téléphone, la page est un Profil : en-tête et liste de réglages, chaque réglage s'ouvrant seul (?page=…). Sur ordinateur, tout est affiché. */
const PAGES: Record<string, string> = { profil: "Modifier le profil", "mot-de-passe": "Mot de passe", abonnement: "Abonnement", notifications: "Notifications" };

export default async function Settings({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await requireUser();
  const user = (await getUser())!;
  const premium = isPremium(user), paid = subscribed(user);
  const subLabel = ({ active: "Actif", trialing: "Essai", past_due: "Paiement en retard", canceled: "Résilié" } as Record<string, string>)[user.subStatus ?? ""] ?? "Inactif";
  const parts = user.name.trim().split(/\s+/);
  const initials = ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts.at(-1)![0] : "")).toUpperCase();
  const [pref] = premium ? await (await getDb()).select({ liveEmail: schema.users.liveEmail }).from(schema.users).where(eq(schema.users.id, user.id)).catch(() => []) : [];
  const asked = (await searchParams).page ?? "";
  const page = PAGES[asked] && (asked !== "notifications" || premium) ? asked : "";
  const plan = paid ? (user.plan === "vip" ? "VIP" : "Premium") : premium ? "Premium" : "Gratuit";
  const mailOn = pref?.liveEmail ?? true;
  return (
    <div className="wrap set" data-page={page}>
      {page ? (
        <div className="prf-nav"><Link href="/parametres" aria-label="Retour au profil"><Icon name="left" size={24} /></Link><h1>{PAGES[page]}</h1></div>
      ) : (
        <div className="prf">
          <h1>Profil</h1>
          <div className="prf-hd">
            <span className="me-i big">{initials}</span>
            <Suspense fallback={<PfStats positions="…" perf="…" since={user.createdAt} />}><MyStats userId={user.id} since={user.createdAt} /></Suspense>
          </div>
          <b className="prf-nm">{user.name}</b>
          <p className="mute sm">{isAdvisor(user) ? "Conseiller" : plan === "Gratuit" ? "Compte gratuit" : `Membre ${plan}`}</p>
          <div className="prf-bt"><Link href="/parametres?page=profil">Modifier le profil</Link><Link href="/parametres?page=abonnement">Mon abonnement</Link></div>
          <h2>Réglages</h2>
          <Link className="prf-r" href={premium ? "/parametres?page=notifications" : "/abonnement"}><Icon name="bell" size={23} /><span>Notifications</span>{premium ? <PushState /> : <em>Premium</em>}<Icon name="right" size={18} /></Link>
          <Link className="prf-r" href="/parametres?page=mot-de-passe"><Icon name="lock" size={23} /><span>Mot de passe</span><Icon name="right" size={18} /></Link>
          <Link className="prf-r" href="/parametres?page=abonnement"><Icon name="card" size={23} /><span>Abonnement et paiement</span><em>{plan}</em><Icon name="right" size={18} /></Link>
          {isAdvisor(user) && <Link className="prf-r" href="/admin"><Icon name="target" size={23} /><span>Admin</span><Icon name="right" size={18} /></Link>}
          <h2>Informations</h2>
          <Link className="prf-r" href="/cgv"><Icon name="doc" size={23} /><span>Conditions générales</span><Icon name="right" size={18} /></Link>
          <Link className="prf-r" href="/confidentialite"><Icon name="lock" size={23} /><span>Confidentialité</span><Icon name="right" size={18} /></Link>
          <form action={logout}><button className="prf-r out"><Icon name="logout" size={23} /><span>Se déconnecter</span></button></form>
        </div>
      )}
      <div className="set-hd">
        <span className="me-i big">{initials}</span>
        <div><h1>Paramètres</h1><p className="mute" style={{ margin: "4px 0 0" }}>{user.name} · {user.email} · {isAdvisor(user) ? "Conseiller" : "Client"}</p></div>
      </div>

      <div className="set-grid">
        <section className="panel" data-s="profil">
          <h2>Identifiants</h2>
          <p className="mute sm">Votre nom et l&apos;adresse e-mail qui sert à vous connecter.</p>
          <ProfileForm name={user.name} email={user.email} phone={user.phone} />
        </section>

        <section className="panel" data-s="mot-de-passe">
          <h2>Mot de passe</h2>
          <p className="mute sm">8 caractères minimum. Changer le mot de passe déconnecte vos autres appareils.</p>
          <PasswordForm />
        </section>

        <section className="panel" data-s="abonnement">
          <h2>Abonnement</h2>
          <div className="set-plan">
            <div><span className="mute sm">Formule actuelle</span><b>{paid ? (user.plan === "vip" ? `VIP · ${user.planPeriod === "annuel" ? `${euro(VIP.yearly)} / an` : `${euro(VIP.monthly)} / mois`}` : `Premium · ${user.planPeriod === "annuel" ? `${euro(PREMIUM.yearly)} / an` : `${euro(PREMIUM.monthly)} / mois`}`) : user.premiumGranted ? "Premium offert" : premium ? "Premium (accès conseiller)" : "Gratuit"}</b></div>
            {user.subStatus && <span className="lc-pill" style={{ background: "#f7f7f7", color: "#464646" }}>{subLabel}</span>}
          </div>
          {user.currentPeriodEnd && paid && <p className="mute sm">{user.subStatus === "trialing" ? "Offert, premier prélèvement le" : "Prochain renouvellement le"} {user.currentPeriodEnd.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}.</p>}
          <div className="sub-act">
            {(user.stripeCustomerId || (paid && whopEnabled())) && <a className="pill-btn" href="/abonnement/portail">Gérer mon abonnement</a>}
            {!premium && <a className="pill-btn dark" href="/abonnement">Passer Premium</a>}
          </div>
          {!billingEnabled() && <p className="mute sm">Le paiement en ligne s&apos;ouvre dès que le paiement (Whop ou Stripe) est configuré.</p>}
          {market.id === "catalog" && <p className="mute sm">Version de test : près de 40 000 vraies actions et 18 000 ETF avec cours publics gratuits. Données complètes dès l&apos;ajout de la source de données EODHD.</p>}
        </section>

        {premium && (
          <section className="panel" id="alertes" data-s="notifications">
            <h2>Alertes de notre portefeuille</h2>
            <p className="mute sm">Soyez prévenu à chaque achat ou vente que nous publions, même quand MarketKap est fermé.</p>
            <NotifyButton card />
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

function PfStats({ positions, perf, since }: { positions: string; perf: string; since: Date }) {
  return <div className="prf-st"><div><b>{positions}</b>position{positions === "0" || positions === "1" ? "" : "s"}</div><div><b>{perf}</b>performance</div><div><b>{since.getFullYear()}</b>membre depuis</div></div>;
}

/** Nombre de lignes et performance totale, tous portefeuilles du client confondus. */
async function MyStats({ userId, since }: { userId: string; since: Date }) {
  const db = await getDb();
  const pfs = await db.select({ id: schema.portfolios.id }).from(schema.portfolios).where(eq(schema.portfolios.userId, userId));
  const txs = pfs.length ? await db.select().from(schema.transactions).where(inArray(schema.transactions.portfolioId, pfs.map((p) => p.id))) : [];
  const s = await portfolioStats(txs).catch(() => null);
  return <PfStats positions={s ? String(s.rows.length) : "–"} perf={s?.cost ? pct(s.total / s.cost - 1) : "–"} since={since} />;
}
