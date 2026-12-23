import Link from "next/link";
import { notFound } from "next/navigation";
import { desc } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { isAdvisor } from "@/lib/roles";
import { getDb, schema } from "@/db";
import { repickWeekly, setPremiumGrant, setScaleMember } from "@/lib/actions";
import { ProgrammeCodeForm } from "@/components/ProgrammeCodeForm";
import { DiscordUrlForm } from "@/components/DiscordUrlForm";
import { baseUrl } from "@/lib/billing";
import { monthsOf } from "@/lib/programme";
import { communityDiscordUrl, programmeCode, programmeCount, whopEnabled, whopProgramme } from "@/lib/whop";
import { Kpi } from "@/components/Viz";

export const metadata = { title: "Admin" };
export const dynamic = "force-dynamic";

const ACTIVE = new Set(["active", "trialing", "past_due"]);
const SUB_LABEL: Record<string, string> = { active: "Actif", trialing: "Essai", past_due: "Paiement en retard", canceled: "Résilié", incomplete: "Incomplet", unpaid: "Impayé" };
const PLAN_MSG = {
  ok: "Le lien Whop est bien réglé.",
  absent: "Crée dans Whop un lien Premium mensuel dont le titre contient « Programme », avec 184 jours d'essai gratuit.",
  essai: "Le lien « Programme » existe dans Whop, mais son essai gratuit manque ou est trop court.",
  prix: "Le lien « Programme » doit coûter 47 € par mois, en euros, sans frais de départ.",
  inconnu: "Impossible de lire les liens Whop pour le moment.",
};
type P = { searchParams: Promise<{ q?: string; f?: string }> };

/** Espace admin : réservé aux adresses de ADVISOR_EMAILS (404 pour tout autre compte). */
export default async function Admin({ searchParams }: P) {
  const me = await requireUser();
  if (!isAdvisor(me)) notFound();
  const { q = "", f = "tous" } = await searchParams;
  const db = await getDb();
  const [users, [pick], code, used, plan, base, discord] = await Promise.all([
    db.select({
      id: schema.users.id, name: schema.users.name, email: schema.users.email, phone: schema.users.phone, createdAt: schema.users.createdAt,
      subStatus: schema.users.subStatus, currentPeriodEnd: schema.users.currentPeriodEnd, premiumGranted: schema.users.premiumGranted, scaleMember: schema.users.scaleMember, stripeCustomerId: schema.users.stripeCustomerId,
    }).from(schema.users).orderBy(desc(schema.users.createdAt)),
    db.select().from(schema.weeklyPicks).orderBy(desc(schema.weeklyPicks.pickedAt)).limit(1),
    programmeCode(), programmeCount(), whopEnabled() ? whopProgramme(true) : null, baseUrl(), communityDiscordUrl(),
  ]);
  const kind = (u: (typeof users)[number]) => (isAdvisor(u as never) ? "admin" : u.subStatus === "trialing" ? "essai" : u.subStatus && ACTIVE.has(u.subStatus) ? "paye" : u.premiumGranted ? "offert" : "gratuit");
  const counts = { paye: 0, essai: 0, offert: 0, gratuit: 0, admin: 0 };
  users.forEach((u) => counts[kind(u)]++);
  const week = users.filter((u) => Date.now() - u.createdAt.getTime() < 7 * 86400e3).length;
  const needle = q.trim().toLowerCase();
  const list = users
    .filter((u) => f === "tous" || (f === "premium" ? ["paye", "essai", "offert"].includes(kind(u)) : kind(u) === f))
    .filter((u) => !needle || [u.name, u.email, u.phone ?? ""].some((v) => v.toLowerCase().includes(needle)));
  const d = (x: Date | null) => (x ? x.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }) : "—");
  const tabs: [string, string][] = [["tous", `Tous (${users.length})`], ["gratuit", `Gratuits (${counts.gratuit})`], ["premium", `Premium (${counts.paye + counts.essai + counts.offert})`]];

  return (
    <div className="wrap adm">
      <div className="pagehd"><div><h1>Admin</h1><p className="mute">Inscrits, abonnements et accès Premium. Visible par toi seul.</p></div><Link href="/admin/notre-portefeuille" className="acc">Gérer Notre portefeuille</Link></div>
      <div className="kpi4" style={{ marginBottom: 16 }}>
        <Kpi hi icon="chart" title="Inscrits" value={String(users.length)} sub={`+${week} ces 7 derniers jours`} />
        <Kpi icon="coins" title="Premium payants" value={String(counts.paye)} sub={`${(counts.paye * 29.7).toLocaleString("fr-FR", { maximumFractionDigits: 0 })} € par mois environ`} />
        <Kpi icon="spark" title="Premium offerts" value={String(counts.offert + counts.essai)} sub={counts.essai ? `dont ${counts.essai} avec prélèvement ensuite` : "accès sans paiement"} />
        <Kpi icon="wallet" title="Gratuits" value={String(counts.gratuit)} sub={users.length ? `${Math.round((counts.gratuit / users.length) * 100)} % des inscrits` : "—"} />
      </div>

      <section className="panel adm-pick">
        <div><span className="mute sm">Top Pick de la semaine (choisi automatiquement chaque lundi à 9 h, heure de Dubaï)</span>
          <b>{pick ? `${pick.name} · ${pick.symbol}` : "Pas encore choisi"}</b>{pick && <small className="mute">Choisi le {d(pick.pickedAt)}</small>}</div>
        <form action={repickWeekly}><button className="pill-btn">Relancer le choix maintenant</button></form>
      </section>

      <section className="panel adm-pick">
        <div><span className="mute sm">Code des clients du programme (Premium offert, puis prélèvement mensuel)</span>
          <b>{plan?.state === "ok" ? `${monthsOf(plan.days)} mois offerts` : "Lien Whop à régler"}</b>
          <small className="mute">{plan ? PLAN_MSG[plan.state] : "Whop n'est pas configuré."} {used} client{used > 1 ? "s" : ""} en {used > 1 ? "ont" : "a"} profité.</small></div>
        <ProgrammeCodeForm code={code ?? ""} link={code && plan?.state === "ok" ? `${base}/abonnement/choix?code=${encodeURIComponent(code)}` : null} />
      </section>

      <section className="panel adm-pick">
        <div><span className="mute sm">Lien du bouton « Rejoindre sur Discord » (page Communauté)</span>
          <b>{discord ? "Bouton actif pour les abonnés" : "Pas de lien : les abonnés voient « bientôt »"}</b>
          <small className="mute">Colle l&apos;adresse de l&apos;app Discord de ton whop. Whop donne l&apos;accès aux abonnés et sort ceux qui résilient.</small></div>
        <DiscordUrlForm url={discord} />
      </section>

      <section className="panel">
        <div className="adm-bar">
          <nav className="chips">{tabs.map(([k, l]) => <Link key={k} href={`/admin?f=${k}${q ? `&q=${encodeURIComponent(q)}` : ""}`} aria-current={f === k ? "page" : undefined}>{l}</Link>)}</nav>
          <form className="adm-q"><input type="hidden" name="f" value={f} /><input name="q" defaultValue={q} placeholder="Nom, e-mail ou téléphone" aria-label="Rechercher un client" /></form>
        </div>
        <div className="adm-tw">
          <table className="adm-t">
            <thead><tr><th>Client</th><th>Téléphone</th><th>Inscrit le</th><th>Accès</th><th>Abonnement</th><th>Chat Scale</th><th /></tr></thead>
            <tbody>
              {list.map((u) => {
                const k = kind(u);
                return (
                  <tr key={u.id}>
                    <td><div className="adm-c"><b>{u.name}</b><a href={`mailto:${u.email}`}>{u.email}</a></div></td>
                    <td>{u.phone ? <a href={`tel:${u.phone.replace(/[^+0-9]/g, "")}`}>{u.phone}</a> : <span className="mute">—</span>}</td>
                    <td>{d(u.createdAt)}</td>
                    <td><span className={`adm-tag ${k}`}>{{ paye: "Premium payant", essai: "Mois offerts", offert: "Premium offert", gratuit: "Gratuit", admin: "Admin" }[k]}</span></td>
                    <td className="sm">{u.subStatus ? <>{SUB_LABEL[u.subStatus] ?? u.subStatus}{u.currentPeriodEnd && <span className="mute"> · jusqu&apos;au {d(u.currentPeriodEnd)}</span>}</> : <span className="mute">—</span>}</td>
                    <td>{k === "admin" ? <span className="mute sm">Accès admin</span> : (
                      <form action={setScaleMember.bind(null, u.id, !u.scaleMember)}>
                        <button className={`pill-btn${u.scaleMember ? "" : " dark"}`}>{u.scaleMember ? "Retirer Scale" : "Donner Scale"}</button>
                      </form>
                    )}</td>
                    <td>{k !== "admin" && k !== "paye" && k !== "essai" && (
                      <form action={setPremiumGrant.bind(null, u.id, !u.premiumGranted)}>
                        <button className={`pill-btn${u.premiumGranted ? "" : " dark"}`}>{u.premiumGranted ? "Retirer Premium" : "Passer Premium"}</button>
                      </form>
                    )}</td>
                  </tr>
                );
              })}
              {!list.length && <tr><td colSpan={7} className="mute">Aucun client ne correspond.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
