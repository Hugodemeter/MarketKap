import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { isPremium, requireMember } from "@/lib/billing";
import { isAdvisor } from "@/lib/roles";
import { market } from "@/lib/market";
import { compact, money, pct, tone } from "@/lib/format";
import { allPicks, liveAnalysis, type PickAnalysis } from "@/lib/picks";
import { STRATEGY } from "@/lib/strategy";
import { PICK_YEAR } from "@/lib/offers";
import { closeCall, deleteCall, setPickTarget, setYearPick } from "@/lib/actions";
import { PremiumLock } from "@/components/PremiumLock";
import { Logo } from "@/components/Logo";

export const metadata = { title: "Stock pick" };

const date = (d: Date) => d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Dubai" });
const pts = (v: number | null) => (v == null ? "—" : `${v > 0 ? "+" : ""}${(v * 100).toFixed(1).replace(".", ",")} pt`);

export default async function PickPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireMember();
  const advisor = isAdvisor(user);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const c = (await allPicks()).find((r) => r.id === id);
  if (!c) notFound();

  // Pick du jour ou de la semaine : rien n'est envoyé à un compte gratuit.
  if (c.fresh && !isPremium(user)) {
    return (
      <div className="wrap">
        <p><Link href="/stock-picks" className="mute sm">← Stock Picks</Link></p>
        <PremiumLock title="Stock pick de la semaine" text={`Ce stock pick a été publié le ${date(c.createdAt)}. Sa thèse, son analyse et ses objectifs sont réservés aux membres Premium pendant 7 jours, puis il rejoint les anciens stock picks, ouverts à tous.`} />
      </div>
    );
  }

  const a = (c.analysis as PickAnalysis | null) ?? (await liveAnalysis(c.symbol));
  const passed = new Set(a?.passed ?? []);
  const toTarget = c.targetPrice ? (c.now - c.entryPrice) / (c.targetPrice - c.entryPrice) : null;
  const remove = async () => { "use server"; await deleteCall(c.id); redirect("/stock-picks"); };

  return (
    <div className="wrap">
      <p><Link href="/stock-picks" className="mute sm">← Stock Picks</Link></p>
      <div className="panel callcard">
        <div className="top">
          <div className="withlogo" style={{ gap: 14 }}>
            <Logo symbol={c.symbol} name={c.name} src={market.logo(c.symbol)} size={52} />
            <span>
              <div className="row" style={{ alignItems: "center", gap: 8 }}>
                <span className={`pill${c.status === "open" ? " acc" : ""}`}>{c.status === "open" ? "En cours" : "Clôturé"}</span>
                {c.pickYear && <span className="pill dark">#1 stock pick {c.pickYear}</span>}
                <span className="mute sm">{c.source === "auto" ? "Sélection de la méthode" : "Publié par Scale Investor"} · {date(c.createdAt)}</span>
              </div>
              <h1 style={{ margin: "8px 0 2px" }}>{c.name} <span className="mute sm">{c.symbol}</span></h1>
              <p style={{ margin: 0, fontWeight: 600 }}>{c.title}</p>
            </span>
          </div>
          <div style={{ textAlign: "right" }}><div className={`big ${tone(c.perf)}`} style={{ fontSize: 32 }}>{pct(c.perf)}</div><span className="mute sm">depuis le pick</span></div>
        </div>
      </div>

      <div className="grid2" style={{ marginTop: 16, alignItems: "start" }}>
        <div className="stackv">
          <section className="panel sp-sec">
            <h2>Thèse d&apos;investissement</h2>
            <p style={{ margin: 0, lineHeight: 1.6 }}>{c.thesis}</p>
          </section>
          <section className="panel sp-sec">
            <div className="phd"><h2>Analyse financière</h2><Link href={`/actions/${encodeURIComponent(c.symbol)}`}>Fiche complète</Link></div>
            {a ? (
              <>
                <div className="ratios" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(140px,1fr))" }}>
                  {[["Croissance du CA", `${pct(a.growth)} / an`], ["Marge opérationnelle", pct(a.margin, 1, false)], ["Évolution de la marge", pts(a.marginDelta)], ["Free cash flow", `${pct(a.fcfGrowth)} / an`], ["Dilution", `${pct(a.dilution)} / an`], ["Prix / FCF", a.pfcf ? `${a.pfcf.toFixed(1).replace(".", ",")}x` : "—"], ["Capitalisation", compact(a.marketCap, c.currency)], ["Secteur", a.sector]].map(([k, v]) => (
                    <div key={k} style={{ background: "var(--panel2)" }}><span className="mute sm">{k}</span><b style={{ fontSize: 17 }}>{v}</b></div>
                  ))}
                </div>
                <h3 style={{ margin: "6px 0 0" }}>Critères de la méthode : {passed.size} sur {STRATEGY.criteria.length}</h3>
                <ul className="sp-crit">{STRATEGY.criteria.map((k) => <li key={k.key} className={passed.has(k.label) ? "" : "no"}>{k.label}</li>)}</ul>
                <p className="note">{c.analysis ? `Chiffres sur 3 ans, au moment du pick (${date(c.createdAt)}).` : "Chiffres sur 3 ans, à jour."} Source : comptes publiés.</p>
              </>
            ) : <p className="mute">Analyse indisponible pour le moment. <Link href={`/actions/${encodeURIComponent(c.symbol)}`}>Voir la fiche</Link></p>}
          </section>
        </div>

        <div className="stackv" style={{ alignContent: "start" }}>
          <section className="panel sp-sec">
            <h2>Objectifs visés</h2>
            <div className="ratios" style={{ gridTemplateColumns: "repeat(2,minmax(0,1fr))" }}>
              {[["Cours au pick", money(c.entryPrice, c.currency)], [c.status === "open" ? "Cours actuel" : "Cours de sortie", money(c.now, c.currency)], ["Objectif de cours", c.targetPrice ? money(c.targetPrice, c.currency) : "Non fixé"], ["Horizon", c.horizon ?? "—"], ["Potentiel restant", c.targetPrice && c.status === "open" ? pct(c.targetPrice / c.now - 1) : "—"], ["Objectif de la méthode", "CA > 15 % / an"]].map(([k, v]) => (
                <div key={k} style={{ background: "var(--panel2)" }}><span className="mute sm">{k}</span><b style={{ fontSize: 17 }}>{v}</b></div>
              ))}
            </div>
            {toTarget != null && c.status === "open" && (
              <div><div className="row sm mute" style={{ justifyContent: "space-between", marginBottom: 6 }}><span>Chemin vers l&apos;objectif</span><span>{pct(Math.max(0, Math.min(1, toTarget)), 0, false)}</span></div><div className="prog"><i style={{ width: `${Math.max(0, Math.min(1, toTarget)) * 100}%` }} /></div></div>
            )}
            <p className="sm" style={{ margin: 0 }}>La thèse tient tant que l&apos;entreprise garde une croissance de plus de 15 % par an, des marges en hausse et une dilution faible. On sort selon la grille T.O.B.O. :</p>
            <div className="rules">
              {[["T", "Thèse cassée (croissance ou marges qui décrochent)"], ["O", "Opportunité meilleure ailleurs"], ["B", "Besoin de cash"], ["O", "Objectif de cours atteint"]].map(([l, t], i) => <div className="ok" key={i}><i>{l}</i><span>{t}</span></div>)}
            </div>
          </section>
          {advisor && (
            <section className="panel sp-sec">
              <h2>Gestion (conseiller)</h2>
              <form action={setPickTarget.bind(null, c.id)} className="row" style={{ alignItems: "end" }}>
                <label style={{ flex: 1 }}>Objectif de cours ({c.currency})<input name="targetPrice" type="number" min="0" step="any" defaultValue={c.targetPrice ?? ""} placeholder="Vide = non fixé" /></label>
                <button className="ghost">Enregistrer</button>
              </form>
              <div className="row">
                {c.status === "open" && <form action={closeCall.bind(null, c.id)}><button className="ghost">Clôturer au cours actuel</button></form>}
                {c.status === "open" && <form action={setYearPick.bind(null, c.id, c.pickYear !== PICK_YEAR)}><button className="ghost">{c.pickYear === PICK_YEAR ? `Retirer le #1 ${PICK_YEAR}` : `En faire le #1 ${PICK_YEAR}`}</button></form>}
                <form action={remove}><button className="x">Supprimer</button></form>
              </div>
            </section>
          )}
        </div>
      </div>
      <p className="note" style={{ marginTop: 16 }}>Contenu éducatif, pas un conseil en investissement personnalisé. Investir comporte un risque de perte en capital.</p>
    </div>
  );
}
