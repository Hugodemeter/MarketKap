import Link from "next/link";
import { desc, like } from "drizzle-orm";
import { isPremium, requireMember } from "@/lib/billing";
import { PremiumLock } from "@/components/PremiumLock";
import { isAdvisor } from "@/lib/roles";
import { closeCall, deleteCall, setYearPick } from "@/lib/actions";
import { PICK_YEAR } from "@/lib/offers";
import { getDb, schema } from "@/db";
import { market } from "@/lib/market";
import { money, pct, tone } from "@/lib/format";
import { CallForm } from "@/components/CallForm";
import { Kpi } from "@/components/Viz";

export const metadata = { title: "Calls" };

export default async function CallsPage() {
  const user = await requireMember();
  const advisor = isAdvisor(user);
  const premium = isPremium(user);
  const db = await getDb();
  const calls = await db.select().from(schema.calls).where(like(schema.calls.symbol, "%.%")).orderBy(desc(schema.calls.createdAt));
  const quotes = await market.quotes([...new Set(calls.filter((c) => c.status === "open").map((c) => c.symbol))]).catch(() => []);
  const qOf = Object.fromEntries(quotes.map((q) => [q.symbol, q]));
  const rows = calls.map((c) => {
    const now = c.status === "closed" ? c.exitPrice ?? c.entryPrice : qOf[c.symbol]?.price ?? c.entryPrice;
    const perf = now / c.entryPrice - 1;
    const toTarget = c.targetPrice ? (now - c.entryPrice) / (c.targetPrice - c.entryPrice) : null;
    return { ...c, now, perf, toTarget };
  }).sort((a, b) => (a.status === b.status ? 0 : a.status === "open" ? -1 : 1));
  const open = rows.filter((r) => r.status === "open");
  const closed = rows.filter((r) => r.status === "closed");
  const avg = (a: typeof rows) => (a.length ? a.reduce((s, r) => s + r.perf, 0) / a.length : null);
  const winRate = closed.length ? closed.filter((r) => r.perf > 0).length / closed.length : null;
  const date = (d: Date) => d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });

  return (
    <div className="wrap">
      <div className="pagehd">
        <div><h1>Calls</h1><p className="mute">Les actions que nous avons découvertes et présentées personnellement, avec leur suivi depuis la publication.</p></div>
      </div>
      <div className="kpi4" style={{ marginBottom: 16 }}>
        <Kpi hi icon="megaphone" title="Calls en cours" value={String(open.length)} sub={`${calls.length} publiés au total`} />
        <Kpi icon="chart" title="Performance moyenne" value={pct(avg(open))} sub="des calls en cours" />
        <Kpi icon="target" title="Calls clôturés" value={pct(avg(closed))} sub={`${closed.length} clôturé${closed.length > 1 ? "s" : ""}, performance moyenne`} />
        <Kpi icon="up" title="Taux de réussite" value={winRate == null ? "—" : pct(winRate, 0, false)} sub="des calls clôturés en gain" />
      </div>

      <div className={advisor ? "grid2" : ""}>
        <div className="stackv">
          {!premium && open.length > 0 && <PremiumLock title={`${open.length} call${open.length > 1 ? "s" : ""} en cours, en direct`} text="Les calls en cours (action, thèse, objectif) et les alertes en direct sont réservés aux membres Premium. L'historique des calls clôturés reste ouvert à tous." />}
          {rows.map((c) => !premium && c.status === "open" ? (
            <article className="panel callcard locked" key={c.id}>
              <div className="top">
                <div>
                  <div className="row" style={{ alignItems: "center", gap: 8 }}><span className="pill acc">En cours</span><span className="mute sm">Publié le {date(c.createdAt)}</span></div>
                  <h2 style={{ margin: "10px 0 2px" }}>🔒 Action réservée Premium</h2>
                </div>
                <div style={{ textAlign: "right" }}><div className={`big ${tone(c.perf)}`} style={{ fontSize: 30 }}>{pct(c.perf)}</div><span className="mute sm">depuis le call</span></div>
              </div>
            </article>
          ) : (
            <article className="panel callcard" key={c.id}>
              <div className="top">
                <div>
                  <div className="row" style={{ alignItems: "center", gap: 8 }}>
                    <span className={`pill${c.status === "open" ? " acc" : ""}`}>{c.status === "open" ? "En cours" : "Clôturé"}</span>{c.pickYear && <span className="pill dark">#1 stock pick {c.pickYear}</span>}
                    <span className="mute sm">Publié le {date(c.createdAt)}{c.horizon ? ` · horizon ${c.horizon}` : ""}</span>
                  </div>
                  <h2 style={{ margin: "10px 0 2px" }}><Link href={`/actions/${encodeURIComponent(c.symbol)}`} style={{ textDecoration: "none" }}>{c.name}</Link> <span className="mute sm">{c.symbol}</span></h2>
                  <p style={{ margin: 0, fontWeight: 600 }}>{c.title}</p>
                </div>
                <div style={{ textAlign: "right" }}><div className={`big ${tone(c.perf)}`} style={{ fontSize: 30 }}>{pct(c.perf)}</div><span className="mute sm">depuis le call</span></div>
              </div>
              <blockquote>{c.thesis}</blockquote>
              <div className="ratios" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(130px,1fr))" }}>
                {[["Cours au call", money(c.entryPrice, c.currency)], [c.status === "open" ? "Cours actuel" : "Cours de sortie", money(c.now, c.currency)], ["Objectif", c.targetPrice ? money(c.targetPrice, c.currency) : "—"], ["Potentiel restant", c.targetPrice && c.status === "open" ? pct(c.targetPrice / c.now - 1) : "—"]].map(([a, b]) => (
                  <div key={a} style={{ background: "var(--panel2)" }}><span className="mute sm">{a}</span><b style={{ fontSize: 17 }}>{b}</b></div>
                ))}
              </div>
              {c.toTarget != null && c.status === "open" && (
                <div><div className="row sm mute" style={{ justifyContent: "space-between", marginBottom: 6 }}><span>Chemin vers l&apos;objectif</span><span>{pct(Math.max(0, Math.min(1, c.toTarget)), 0, false)}</span></div><div className="prog"><i style={{ width: `${Math.max(0, Math.min(1, c.toTarget)) * 100}%` }} /></div></div>
              )}
              <div className="row" style={{ alignItems: "center" }}>
                <Link className="btn ghost" href={`/actions/${encodeURIComponent(c.symbol)}`}>Voir l&apos;analyse</Link>
                {advisor && c.status === "open" && <form action={closeCall.bind(null, c.id)}><button className="ghost">Clôturer au cours actuel</button></form>}
                {advisor && c.status === "open" && <form action={setYearPick.bind(null, c.id, c.pickYear !== PICK_YEAR)}><button className="ghost">{c.pickYear === PICK_YEAR ? `Retirer le #1 ${PICK_YEAR}` : `En faire le #1 ${PICK_YEAR}`}</button></form>}
                {advisor && <form action={deleteCall.bind(null, c.id)}><button className="x">Supprimer</button></form>}
              </div>
            </article>
          ))}
          {!rows.length && <div className="panel empty"><h2>Aucun call pour le moment</h2><p className="mute">Les prochaines sélections apparaîtront ici dès leur publication.</p></div>}
        </div>
        {advisor && (
          <div className="stackv" style={{ alignContent: "start" }}>
            <div className="panel"><h2>Publier un call</h2><CallForm /></div>
            <div className="panel">
              <h2>Règle de vente T.O.B.O.</h2>
              <div className="rules">
                {[["T", "Thèse cassée"], ["O", "Opportunité meilleure ailleurs"], ["B", "Besoin de cash"], ["O", "Objectif de prix atteint"]].map(([l, t], i) => <div className="ok" key={i}><i>{l}</i><span>{t}</span></div>)}
              </div>
              <p className="note">Chaque call porte une thèse et un prix cible fixés dès la publication. Clôturez-le quand l&apos;une de ces quatre raisons apparaît.</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
