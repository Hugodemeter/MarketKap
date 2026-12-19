import Link from "next/link";
import { redirect } from "next/navigation";
import { compact, money, pct, tone } from "@/lib/format";
import { evaluate, STRATEGY } from "@/lib/strategy";
import { snapshot, type PickAnalysis } from "@/lib/picks";
import { PICK_YEAR } from "@/lib/offers";
import { closeCall, deleteCall, regenPickAnalysis, savePickAnalysis, setYearPick } from "@/lib/actions";
import { aiEnabled } from "@/lib/ai";
import { SubmitButton } from "@/components/SubmitButton";
import type { AnnualFinancials, Profile, Quote } from "@/lib/market/types";
import type { schema } from "@/db";

type Call = typeof schema.calls.$inferSelect;

const date = (d: Date) => d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Dubai" });
const p0 = (v: number | null | undefined) => (v == null || !isFinite(v) ? "n.d." : `${v > 0 ? "+" : ""}${Math.round(v * 100)} %`);
const pts = (v: number | null) => (v == null ? "n.d." : `${v > 0 ? "+" : ""}${(v * 100).toFixed(1).replace(".", ",")} pt`);
const lines = (t: string | null) => (t ? t.split(/\n+/).map((x) => x.replace(/^[-•]\s*/, "").trim()).filter(Boolean) : []);

/** Lecture de la valorisation, en mots, selon le multiple de free cash flow et la croissance. */
function valuation(pfcf: number | null, growth: number | null) {
  if (pfcf == null) return "Le free cash flow n'est pas encore positif : la valorisation repose sur la trajectoire de croissance, ce qui rend le titre plus sensible aux déceptions.";
  const x = `${pfcf.toFixed(1).replace(".", ",")} fois son free cash flow`;
  if (pfcf < 20) return `L'action se paie ${x}, un multiple modéré pour une croissance de ${p0(growth)} par an.`;
  if (pfcf < 40) return `L'action se paie ${x} : un multiple exigeant, cohérent tant que la croissance reste au-dessus de 15 % par an.`;
  return `L'action se paie ${x} : un multiple élevé, qui suppose que la croissance se poursuive plusieurs années.`;
}

const CONV: Record<string, string> = { forte: "Conviction forte", moderee: "Conviction modérée", faible: "Conviction faible" };

/** Conviction tirée des chiffres quand l'IA n'a pas encore rédigé : croissance, marges, cash et valorisation. */
function computedConviction(a: PickAnalysis, passed: number): { level: string; verdict: string } {
  const g = a.growth ?? 0, m = a.marginDelta ?? 0, f = a.fcfGrowth;
  const score = passed + (g >= 0.3 ? 2 : g >= 0.2 ? 1 : 0) + (m > 0.02 ? 1 : m < 0 ? -1 : 0) + (a.pfcf == null ? -1 : a.pfcf > 60 ? -1 : a.pfcf < 30 ? 1 : 0);
  const level = score >= 6 ? "forte" : score >= 4 ? "moderee" : "faible";
  const why = [
    `chiffre d'affaires ${p0(g)} par an`,
    a.marginDelta != null ? `marge opérationnelle ${pts(a.marginDelta)} en 3 ans` : "",
    f != null ? `free cash flow ${p0(f)} par an` : "",
    a.pfcf != null ? `${a.pfcf.toFixed(0)} fois le free cash flow` : "free cash flow encore négatif",
  ].filter(Boolean).join(", ");
  const head = level === "forte" ? "On y croit fortement" : level === "moderee" ? "On y croit, sous surveillance" : "Dossier spéculatif";
  return { level, verdict: `${head} : ${why}.` };
}

/**
 * Onglet « Notre analyse » d'une action sélectionnée en stock pick, construit comme un article de recherche :
 * points clés, thèse, notre avis, données récentes, opportunités, risques et ce qu'on vise.
 * Les textes du conseiller priment ; à défaut, chaque partie est tirée des comptes publiés.
 */
export function OurAnalysis({ pick, quote, profile, fin, advisor }: { pick: Call; quote: Quote; profile: Profile; fin: AnnualFinancials[]; advisor: boolean }) {
  const live = evaluate(quote, profile, fin);
  const a: PickAnalysis | null = live ? snapshot(live) : (pick.analysis as PickAnalysis | null);
  const now = pick.status === "closed" ? pick.exitPrice ?? pick.entryPrice : isFinite(quote.price) ? quote.price : pick.entryPrice;
  const perf = now / pick.entryPrice - 1;
  const up = pick.targetPrice && pick.status === "open" ? pick.targetPrice / now - 1 : null;
  const toTarget = pick.targetPrice ? (now - pick.entryPrice) / (pick.targetPrice - pick.entryPrice) : null;
  const passed = new Set(a?.passed ?? []);
  const fromHigh = quote.yearHigh ? quote.price / quote.yearHigh - 1 : null;
  const cur = profile.currency;

  const key = a ? [
    `Chiffre d'affaires en croissance de ${p0(a.growth)} par an sur 3 ans.`,
    a.marginDelta != null ? `Marge opérationnelle de ${p0(a.margin)}, ${a.marginDelta > 0 ? "en hausse" : "en baisse"} de ${pts(a.marginDelta)} sur 3 ans.` : null,
    a.fcfGrowth != null ? `Free cash flow : ${p0(a.fcfGrowth)} par an.` : null,
    `${passed.size} critère${passed.size > 1 ? "s" : ""} de la méthode validé${passed.size > 1 ? "s" : ""} sur ${STRATEGY.criteria.length}.`,
    pick.targetPrice ? `Objectif de cours : ${money(pick.targetPrice, pick.currency)}${up != null ? ` (${p0(up)} de potentiel)` : ""}, horizon ${pick.horizon ?? "18 mois"}.` : null,
  ].filter(Boolean) as string[] : [];

  const conv = pick.conviction && pick.verdict ? { level: pick.conviction, verdict: pick.verdict } : a ? computedConviction(a, passed.size) : null;
  const sources = Array.isArray(pick.sources) ? (pick.sources as { title: string; url: string }[]).filter((x) => /^https?:\/\//.test(x.url)) : [];

  const autoOpinion = a ? [
    `${profile.name} grandit de ${p0(a.growth)} par an${a.marginDelta && a.marginDelta > 0 ? ` et gagne ${pts(a.marginDelta)} de marge : la croissance devient plus rentable à chaque exercice` : a.marginDelta != null && a.marginDelta < 0 ? `, mais ses marges reculent de ${pts(a.marginDelta)} : la croissance coûte cher` : ""}.`,
    valuation(a.pfcf, a.growth),
    fromHigh != null ? `Le cours est ${fromHigh > -0.05 ? "proche de son plus haut sur un an" : `à ${p0(fromHigh)} de son plus haut sur un an`}.` : "",
    "Ce que nous suivrons : la croissance du chiffre d'affaires à chaque publication, l'évolution des marges et la dilution.",
  ].filter(Boolean).join(" ") : "";

  const autoOpp = a ? [
    (a.growth ?? 0) > 0.15 ? `Une croissance de ${p0(a.growth)} par an, nettement au-dessus du seuil de 15 % de la méthode.` : null,
    a.marginDelta != null && a.marginDelta > 0 ? `Effet de levier : les marges gagnent ${pts(a.marginDelta)} en 3 ans.` : null,
    a.fcfGrowth != null && a.fcfGrowth > 0 ? `Le free cash flow progresse de ${p0(a.fcfGrowth)} par an, ce qui finance la croissance sans lever de fonds.` : null,
    a.dilution != null && a.dilution < 0 ? "Le nombre d'actions baisse : les rachats renforcent la part de chaque actionnaire." : null,
    a.marketCap >= 1e9 && a.marketCap <= 20e9 ? `Mid-cap (${compact(a.marketCap, cur)}) encore peu suivie, avec de la place pour être revalorisée si la croissance se confirme.` : null,
  ].filter(Boolean) as string[] : [];

  const autoRisk = a ? [
    a.pfcf == null ? "Free cash flow négatif : l'entreprise dépend encore de sa trésorerie ou de financements." : a.pfcf > 40 ? "Valorisation élevée : un ralentissement de la croissance pèserait fortement sur le cours." : null,
    a.marginDelta != null && a.marginDelta < 0 ? "Marges en baisse sur 3 ans : la croissance coûte cher." : null,
    a.dilution != null && a.dilution > 0.02 ? `Dilution de ${p0(a.dilution)} par an : la part de chaque actionnaire se réduit.` : null,
    a.marketCap < 2e9 ? "Petite capitalisation : volatilité plus forte et liquidité plus faible." : null,
    cur !== "EUR" ? `Risque de change : l'action cote en ${cur}.` : null,
    "Ralentissement de la croissance sous 15 % par an : la thèse serait alors à revoir.",
  ].filter(Boolean) as string[] : [];

  const opp = lines(pick.opportunities).length ? lines(pick.opportunities) : autoOpp;
  const risk = lines(pick.risks).length ? lines(pick.risks) : autoRisk;
  const rows = fin.slice(-4);
  const remove = async () => { "use server"; await deleteCall(pick.id); redirect("/stock-picks"); };

  return (
    <div className="oa">
      <article className="panel oa-art">
        <span className="oa-k">✦ Notre analyse</span>
        <h2 className="oa-h">{pick.title}</h2>
        <p className="oa-by">Scale Investor · {date(pick.createdAt)} · {pick.source === "auto" ? "Sélection de la méthode" : "Conviction du conseiller"}{pick.pickYear ? ` · #1 stock pick ${pick.pickYear}` : ""}</p>

        {conv && (
          <div className={`oa-conv ${conv.level}`}><b>{CONV[conv.level] ?? "Notre conviction"}</b><p>{conv.verdict}</p></div>
        )}

        {key.length > 0 && (
          <div className="oa-key"><b>Points clés</b><ul>{key.map((k) => <li key={k}>{k}</li>)}</ul></div>
        )}

        <h3>Thèse d&apos;investissement</h3>
        {lines(pick.thesis).map((t, i) => <p key={i}>{t}</p>)}

        <h3>Ce qu&apos;on en pense</h3>
        {(lines(pick.opinion).length ? lines(pick.opinion) : [autoOpinion]).filter(Boolean).map((t, i) => <p key={i}>{t}</p>)}

        <h3>Les chiffres récents</h3>
        {rows.length ? (
          <div className="oa-tbl">
            <table>
              <thead><tr><th /> {rows.map((r) => <th key={r.label ?? r.year}>{r.label ?? r.year}</th>)}</tr></thead>
              <tbody>
                <tr><td>Chiffre d&apos;affaires</td>{rows.map((r) => <td key={r.year}>{compact(r.revenue, cur)}</td>)}</tr>
                <tr><td>Croissance</td>{rows.map((r) => { const prev = fin[fin.indexOf(r) - 1]; const g = prev?.revenue ? r.revenue / prev.revenue - 1 : null; return <td key={r.year} className={tone(g)}>{p0(g)}</td>; })}</tr>
                <tr><td>Marge opérationnelle</td>{rows.map((r) => <td key={r.year}>{r.revenue ? p0(r.operatingIncome / r.revenue) : "n.d."}</td>)}</tr>
                <tr><td>Résultat net</td>{rows.map((r) => <td key={r.year} className={tone(r.netIncome)}>{compact(r.netIncome, cur)}</td>)}</tr>
                <tr><td>Free cash flow</td>{rows.map((r) => <td key={r.year} className={tone(r.freeCashFlow)}>{compact(r.freeCashFlow, cur)}</td>)}</tr>
                <tr><td>Nombre d&apos;actions</td>{rows.map((r) => <td key={r.year}>{compact(r.sharesOut)}</td>)}</tr>
              </tbody>
            </table>
          </div>
        ) : <p className="mute">Comptes indisponibles pour le moment.</p>}
        {a && (
          <div className="ratios oa-mini">
            {[["Capitalisation", compact(quote.marketCap, cur)], ["Prix / FCF", a.pfcf ? `${a.pfcf.toFixed(1).replace(".", ",")}x` : "n.d."], ["Dilution", `${p0(a.dilution)} / an`], ["Vs plus haut 1 an", p0(fromHigh)]].map(([k, v]) => <div key={k}><span className="mute sm">{k}</span><b>{v}</b></div>)}
          </div>
        )}

        <div className="oa-two">
          <div className="oa-box opp"><h3>Catalyseurs</h3><ul>{opp.map((t) => <li key={t}>{t}</li>)}</ul></div>
          <div className="oa-box risk"><h3>Risques</h3><ul>{risk.map((t) => <li key={t}>{t}</li>)}</ul></div>
        </div>

        <h3>Critères de la méthode : {passed.size} sur {STRATEGY.criteria.length}</h3>
        <ul className="sp-crit">{STRATEGY.criteria.map((k) => <li key={k.key} className={passed.has(k.label) ? "" : "no"}>{k.label}</li>)}</ul>

        {sources.length > 0 && (
          <div className="oa-src"><h3>Nos sources</h3><ol>{sources.map((x) => <li key={x.url}><a href={x.url} target="_blank" rel="noopener noreferrer">{x.title || new URL(x.url).hostname}</a><span>{new URL(x.url).hostname.replace(/^www\./, "")}</span></li>)}</ol></div>
        )}
        <p className="note">Sources : comptes publiés par l&apos;entreprise, cours de bourse{sources.length ? ", presse financière et analyses citées ci-dessus" : ""}. Contenu éducatif, pas un conseil en investissement personnalisé. Investir comporte un risque de perte en capital ; les performances passées ne préjugent pas des performances futures.</p>
      </article>

      <aside className="stackv" style={{ alignContent: "start" }}>
        <section className="panel oa-aim">
          <h3>Ce qu&apos;on vise</h3>
          <div className="oa-perf"><span className="mute sm">Depuis le pick ({money(pick.entryPrice, pick.currency)})</span><b className={tone(perf)}>{pct(perf)}</b></div>
          <div className="ratios" style={{ gridTemplateColumns: "repeat(2,minmax(0,1fr))" }}>
            {[["Objectif de cours", pick.targetPrice ? money(pick.targetPrice, pick.currency) : "Non fixé"], ["Potentiel", up != null ? p0(up) : "—"], ["Horizon", pick.horizon ?? "18 mois"], ["Statut", pick.status === "open" ? "En cours" : "Clôturé"]].map(([k, v]) => <div key={k} style={{ background: "var(--panel2)" }}><span className="mute sm">{k}</span><b style={{ fontSize: 16 }}>{v}</b></div>)}
          </div>
          {toTarget != null && pick.status === "open" && (
            <div><div className="row sm mute" style={{ justifyContent: "space-between", marginBottom: 6 }}><span>Chemin vers l&apos;objectif</span><span>{pct(Math.max(0, Math.min(1, toTarget)), 0, false)}</span></div><div className="prog"><i style={{ width: `${Math.max(0, Math.min(1, toTarget)) * 100}%` }} /></div></div>
          )}
          <Link className="sm" href="/stock-picks">Tous nos stock picks →</Link>
        </section>

        {advisor && (
          <section className="panel sp-sec">
            <h3 id="modifier">Modifier le stock pick (conseiller)</h3>
            <p className="mute sm" style={{ margin: 0 }}>Tout est modifiable, même après publication. Laissez un champ de texte vide pour garder le texte tiré des données. Une idée par ligne pour les risques et opportunités.</p>
            <form action={savePickAnalysis.bind(null, pick.id)} className="stackv" style={{ gap: 10 }}>
              <label className="field">Titre<input name="title" defaultValue={pick.title} maxLength={200} /></label>
              <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
                <label className="field" style={{ flex: 1, minWidth: 140 }}>Cours d&apos;entrée ({pick.currency})<input name="entryPrice" type="number" min="0" step="any" defaultValue={pick.entryPrice} /></label>
                <label className="field" style={{ flex: 1, minWidth: 140 }}>Date de publication<input name="createdAt" type="date" defaultValue={new Date(pick.createdAt).toISOString().slice(0, 10)} /></label>
              </div>
              {pick.status === "closed" && (
                <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
                  <label className="field" style={{ flex: 1, minWidth: 140 }}>Cours de sortie ({pick.currency})<input name="exitPrice" type="number" min="0" step="any" defaultValue={pick.exitPrice ?? ""} /></label>
                  <label className="field" style={{ flex: 1, minWidth: 140 }}>Date de clôture<input name="closedAt" type="date" defaultValue={pick.closedAt ? new Date(pick.closedAt).toISOString().slice(0, 10) : ""} /></label>
                </div>
              )}
              <label className="field">Horizon<input name="horizon" defaultValue={pick.horizon ?? ""} maxLength={40} placeholder="ex. 3 à 5 ans" /></label>
              <label className="field">Thèse<textarea name="thesis" rows={4} defaultValue={pick.thesis} /></label>
              <label className="field">Ce qu&apos;on en pense<textarea name="opinion" rows={4} defaultValue={pick.opinion ?? ""} /></label>
              <label className="field">Opportunités<textarea name="opportunities" rows={3} defaultValue={pick.opportunities ?? ""} /></label>
              <label className="field">Risques<textarea name="risks" rows={3} defaultValue={pick.risks ?? ""} /></label>
              <label className="field">Objectif de cours ({pick.currency})<input name="targetPrice" type="number" min="0" step="any" defaultValue={pick.targetPrice ?? ""} placeholder="Vide = non fixé" /></label>
              <button className="acc">Enregistrer les modifications</button>
            </form>
            {aiEnabled()
              ? <form action={regenPickAnalysis.bind(null, pick.id)}><SubmitButton className="ghost" pending="L'IA rédige… (jusqu'à 4 min)">✦ Faire rédiger par l&apos;IA</SubmitButton></form>
              : <p className="mute sm" style={{ margin: 0 }}>Rédaction par l&apos;IA : ajoutez la clé ANTHROPIC_API_KEY dans Vercel pour l&apos;activer.</p>}
            <div className="row">
              {pick.status === "open" && <form action={closeCall.bind(null, pick.id)}><button className="ghost">Clôturer</button></form>}
              {pick.status === "open" && <form action={setYearPick.bind(null, pick.id, pick.pickYear !== PICK_YEAR)}><button className="ghost">{pick.pickYear === PICK_YEAR ? `Retirer le #1 ${PICK_YEAR}` : `#1 ${PICK_YEAR}`}</button></form>}
              <form action={remove}><button className="x">Supprimer</button></form>
            </div>
          </section>
        )}
      </aside>
    </div>
  );
}
