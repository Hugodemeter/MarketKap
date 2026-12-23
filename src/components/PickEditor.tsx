import Link from "next/link";
import { redirect } from "next/navigation";
import { PICK_YEAR } from "@/lib/offers";
import { closeCall, deleteCall, regenReport, restoreReportAction, savePickAnalysis, saveReportAction, setYearPick } from "@/lib/actions";
import { aiEnabled } from "@/lib/ai";
import { SubmitButton } from "@/components/SubmitButton";
import type { PickReport } from "@/lib/report";
import type { Call } from "@/db/schema";

/** Conseiller : objectif, horizon, cours d'entrée et textes d'un stock pick. Les textes sont gardés en base mais ne sont plus affichés aux clients (Hugo, 23/12). */
export function PickEditor({ pick, report, newResults }: { pick: Call; report?: PickReport | null; newResults?: string | null }) {
  const remove = async () => { "use server"; await deleteCall(pick.id); redirect("/stock-picks"); };
  const pending = report?.status === "pending" && report.startedAt && Date.now() - new Date(report.startedAt).getTime() < 6 * 60_000;
  return (
    <div className="pick-ed">
      <Link className="sm" href="?onglet=recap" scroll={false}>← Retour à l&apos;aperçu</Link>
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
          {!report?.body && <>
            <label className="field">Thèse<textarea name="thesis" rows={4} defaultValue={pick.thesis} /></label>
            <label className="field">Ce qu&apos;on en pense<textarea name="opinion" rows={4} defaultValue={pick.opinion ?? ""} /></label>
            <label className="field">Opportunités<textarea name="opportunities" rows={3} defaultValue={pick.opportunities ?? ""} /></label>
            <label className="field">Risques<textarea name="risks" rows={3} defaultValue={pick.risks ?? ""} /></label>
          </>}
          <label className="field">Objectif de cours ({pick.currency})<input name="targetPrice" type="number" min="0" step="any" defaultValue={pick.targetPrice ?? ""} placeholder="Vide = non fixé" /></label>
          <button className="acc">Enregistrer les modifications</button>
        </form>
        <div className="row">
          {pick.status === "open" && <form action={closeCall.bind(null, pick.id)}><button className="ghost">Clôturer</button></form>}
          {pick.status === "open" && <form action={setYearPick.bind(null, pick.id, pick.pickYear !== PICK_YEAR)}><button className="ghost">{pick.pickYear === PICK_YEAR ? `Retirer le #1 ${PICK_YEAR}` : `#1 ${PICK_YEAR}`}</button></form>}
          <form action={remove}><button className="x">Supprimer</button></form>
        </div>
      </section>

      <section className="panel sp-sec">
        <h3 id="note">Note de recherche (conseiller)</h3>
        <p className="mute sm" style={{ margin: 0 }}>Gardée ici, elle n&apos;est plus affichée aux clients.</p>
        {newResults && <p className="rp-new">Nouveaux résultats publiés ({newResults}) depuis la rédaction{report?.basis ? ` (basée sur ${report.basis})` : ""} : régénérez la note pour l&apos;actualiser.</p>}
        {pending
          ? <p className="mute sm" style={{ margin: 0 }}>Rédaction en cours (2 à 4 minutes) : actualisez la page dans un instant.</p>
          : (aiEnabled() || !report?.body) && <form action={regenReport.bind(null, pick.id)}><SubmitButton className={newResults ? "acc" : "ghost"} pending="Lancement…">{report?.body ? "↻ Régénérer la note" : "✦ Rédiger la note"}</SubmitButton></form>}
        {report?.status === "error" && report.error && <p className="err sm" style={{ margin: 0 }}>Dernière rédaction échouée : {report.error}. {report.body ? "La version précédente est conservée." : ""}</p>}
        {!aiEnabled() && <p className="mute sm" style={{ margin: 0 }}>Recherche web et rédaction par l&apos;IA non activées (clé ANTHROPIC_API_KEY absente de Vercel) : la note est une trame tirée des comptes publiés, à compléter à la main.</p>}
        {report?.body && (
          <form action={saveReportAction.bind(null, pick.id)} className="stackv" style={{ gap: 8 }}>
            <label className="field">Texte de la note <small className="mute">(## titre, ### sous-titre, - puce, **gras**, [texte](https://lien))</small><textarea name="body" rows={22} defaultValue={report.body} style={{ fontFamily: "ui-monospace, Menlo, monospace", fontSize: 12.5, lineHeight: 1.5 }} /></label>
            <button className="acc">Enregistrer la note</button>
          </form>
        )}
        {report?.prev && <form action={restoreReportAction.bind(null, pick.id)}><button className="ghost">Revenir à la version précédente</button></form>}
      </section>
    </div>
  );
}
