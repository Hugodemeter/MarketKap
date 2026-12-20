import Link from "next/link";
import { isPremium, requireMember } from "@/lib/billing";
import { isAdvisor } from "@/lib/roles";
import { market } from "@/lib/market";
import { money, num, pct, tone } from "@/lib/format";
import { allPicks, type PickRow } from "@/lib/picks";
import { livePortfolio, markLiveSeen } from "@/lib/live";
import { deleteLiveTrade } from "@/lib/actions";
import { CallForm } from "@/components/CallForm";
import { LiveTradeForm } from "@/components/LiveTradeForm";
import { AutoRefresh, NotifyButton } from "@/components/LiveWatcher";
import { PremiumLock } from "@/components/PremiumLock";
import { Logo } from "@/components/Logo";

// Rédaction par l'IA d'un pick publié : laisser jusqu'à 5 minutes.
export const maxDuration = 300;
export const dynamic = "force-dynamic";
export const metadata = { title: "Stock Picks" };

/** Onglets de la page fusionnée (maquette A, Hugo 20/12) : stock picks + notre portefeuille en direct. */
const TABS = [["tout", "Tout"], ["portefeuille", "En portefeuille"], ["picks", "Stock picks"], ["anciens", "Anciens picks"]] as const;
type Tab = (typeof TABS)[number][0];
type Status = "Portefeuille" | "Pick du jour" | "Pick" | "Ancien pick";
type Row = {
  key: string; symbol: string; name: string; status: Status; sub: string; currency: string;
  weight?: number; pru?: number; perf: number | null; day: number | null; closed?: boolean;
  /** compte gratuit : nom, logo et cours ne partent pas vers le navigateur */
  locked?: boolean; edit?: string;
};

const dShort = (d: Date) => d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "Asia/Dubai" });
const dMonth = (d: Date) => d.toLocaleDateString("fr-FR", { month: "short", year: "numeric", timeZone: "Asia/Dubai" });
const at = (d: Date) => d.toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });
const avg = (a: number[]) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : null);
const YEAR = 365.25 * 86400_000;

/** Performance sur 1 an : cours actuel contre la clôture d'il y a un an (ou la plus ancienne si l'action est plus jeune). */
async function perf1y(symbol: string, now: number) {
  const bars = await market.history(symbol, 1).catch(() => []);
  const from = new Date(Date.now() - YEAR).toISOString().slice(0, 10);
  const b = bars.find((x) => x.time >= from) ?? bars[0];
  return b && b.close > 0 ? now / b.close - 1 : null;
}

export default async function StockPicksPage({ searchParams }: { searchParams: Promise<{ onglet?: string }> }) {
  const user = await requireMember();
  const advisor = isAdvisor(user), premium = isPremium(user);
  const { onglet } = await searchParams;
  const tab: Tab = TABS.some(([k]) => k === onglet) ? (onglet as Tab) : "tout";

  const [picks, live] = await Promise.all([allPicks(), livePortfolio()]);
  const fresh = picks.filter((r) => r.fresh);
  const old = picks.filter((r) => !r.fresh).sort((a, b) => b.perf - a.perf);
  const syms = [...new Set([...live.positions.map((p) => p.symbol), ...picks.filter((r) => r.status === "open").map((r) => r.symbol)])];
  const [quotes, y1] = await Promise.all([
    syms.length ? market.quotes(syms).catch(() => []) : [],
    Promise.all(live.positions.map((p) => perf1y(p.symbol, p.now))),
  ]);
  const dayOf = new Map(quotes.filter((q) => Number.isFinite(q.changePct)).map((q) => [q.symbol, q.changePct]));
  if (premium) await markLiveSeen(user.id);

  // En-tête : moyenne de tous les picks depuis l'achat ; portefeuille sur 1 an (lignes actuelles, pondérées par leur poids).
  const picksAvg = avg(picks.map((r) => r.perf));
  const wy = live.positions.map((p, i) => [p.weight, y1[i]] as const).filter(([, v]) => v != null) as [number, number][];
  const wSum = wy.reduce((s, [w]) => s + w, 0);
  const pf1y = wSum ? wy.reduce((s, [w, v]) => s + w * v, 0) / wSum : null;

  const pfRows: Row[] = live.positions.map((p, i) => ({
    key: `pf-${p.symbol}`, symbol: p.symbol, name: p.name, status: "Portefeuille", currency: p.currency,
    sub: `${pct(p.weight, 0, false)} du portefeuille`, weight: p.weight, pru: p.avgCost, perf: y1[i], day: dayOf.get(p.symbol) ?? null, locked: !premium,
  }));
  const pickRow = (c: PickRow, status: Status): Row => ({
    key: `pk-${c.id}`, symbol: c.symbol, name: c.name, status, currency: c.currency,
    sub: c.status === "closed" ? `clôturé · acheté en ${dMonth(c.createdAt)}` : status === "Ancien pick" ? `acheté en ${dMonth(c.createdAt)}` : `acheté le ${dShort(c.createdAt)}`,
    perf: c.perf, day: c.status === "open" ? dayOf.get(c.symbol) ?? null : null, closed: c.status === "closed",
    locked: !premium && status !== "Ancien pick",
    edit: advisor ? `/actions/${encodeURIComponent(c.symbol)}?onglet=analyse#modifier` : undefined,
  });
  const freshRows = fresh.map((c, i) => pickRow(c, i === 0 ? "Pick du jour" : "Pick"));
  const oldRows = old.map((c) => pickRow(c, "Ancien pick"));
  const rows = tab === "portefeuille" ? pfRows : tab === "picks" ? freshRows : tab === "anciens" ? oldRows : [...freshRows.slice(0, 1), ...pfRows, ...freshRows.slice(1)];

  const NOTE: Record<Tab, string> = {
    tout: "Les lignes de notre portefeuille et nos stock picks du moment. Chaque performance précise sa période : 1 an pour le portefeuille, depuis l'achat pour un pick.",
    portefeuille: "Ce que nous détenons vraiment : poids, prix de revient et performance sur 1 an. Les quantités ne sont jamais montrées.",
    picks: "Les 7 derniers stock picks, le pick du jour en premier, avec leur performance depuis l'achat (cours du jour de publication).",
    anciens: "Tous nos anciens stock picks, gagnants comme perdants, du plus performant au moins performant, depuis l'achat.",
  };
  const EMPTY: Record<Tab, string> = {
    tout: "Rien à afficher pour l'instant.",
    portefeuille: "Aucune ligne publiée pour l'instant. Les positions apparaîtront ici dès le premier achat.",
    picks: "Le prochain stock pick sera publié demain à 9 h.",
    anciens: "Chaque nouveau pick fait sortir le plus ancien des 7 picks du moment, qui rejoint alors cette liste.",
  };
  const perfHead = tab === "portefeuille" ? "Perf. 1 an" : tab === "tout" ? "Performance" : "Depuis l'achat";
  const showStatus = tab === "tout", showW = tab === "tout" || tab === "portefeuille", showPru = tab === "portefeuille";
  const lockedTab = !premium && tab !== "anciens";

  return (
    <div className="wrap sl">
      {premium && <AutoRefresh seconds={30} />}
      <div className="pagehd">
        <div>
          <h1 className="lv-h">Stock Picks <span className="lv-live"><i />En direct</span></h1>
          <p className="mute">Nos stock picks et notre propre portefeuille, au même endroit, mis à jour en temps réel.</p>
        </div>
        {premium && <NotifyButton />}
      </div>

      <section className="sl-hero" aria-label="Performances">
        <div><small>Nos stock picks, en moyenne</small><b className={tone(picksAvg)}>{pct(picksAvg)}</b><span>depuis l&apos;achat</span></div>
        <div><small>Notre portefeuille</small><b className={`sm ${tone(pf1y)}`}>{pct(pf1y)}</b><span>sur 1 an</span></div>
      </section>

      <nav className="tabs co-tabs sl-tabs" aria-label="Vue">
        {TABS.map(([k, l]) => <Link key={k} className="btn" href={k === "tout" ? "/stock-picks" : `?onglet=${k}`} aria-current={k === tab ? "page" : undefined} scroll={false}>{l}</Link>)}
      </nav>
      <p className="mute sm sl-note">{NOTE[tab]}</p>

      <section className="mp-card sl-card">
        {rows.length ? (
          <table className="mp-t sl-t">
            <thead><tr>
              <th>Entreprise</th>{showStatus && <th className="sl-d">Statut</th>}{showW && <th className="sl-d">Poids</th>}{showPru && <th className="sl-d">PRU</th>}
              <th>{perfHead}</th><th>Jour</th>{advisor && tab !== "portefeuille" && <th className="sl-d" />}
            </tr></thead>
            <tbody>{rows.map((r) => <Line key={r.key} r={r} tab={tab} showStatus={showStatus} showW={showW} showPru={showPru} advisor={advisor} />)}</tbody>
          </table>
        ) : <p className="mute">{EMPTY[tab]}</p>}
      </section>

      {lockedTab && rows.length > 0 && (
        <div style={{ marginTop: 16 }}>
          <PremiumLock compact title="Voyez les actions, nos picks et chaque mouvement" text="Le pick du jour et les 7 picks du moment, les actions de notre portefeuille avec leur poids et nos prix d'achat, chaque achat et vente, et une alerte dès qu'un mouvement est publié." />
        </div>
      )}

      {premium && tab === "portefeuille" && (
        <section className="panel" style={{ marginTop: 16 }}>
          <div className="phd"><h2>Les mouvements</h2>{advisor && <Link href="/admin/notre-portefeuille" className="mute sm">Gérer comme un portefeuille →</Link>}</div>
          {live.moves.length ? (
            <ol className="lv-moves">
              {live.moves.map((m) => (
                <li key={m.id}>
                  <span className={`lv-side ${m.side}`}>{m.side === "buy" ? "Achat" : "Vente"}</span>
                  <div>
                    <b>{m.name}</b> <span className="mute sm">{m.kind}{m.weightAfter != null && m.kind !== "Vente totale" && m.kind !== "Vente" ? ` · ${pct(m.weightAfter, 0, false)} du portefeuille` : ""}</span>
                    <small className="mute">{at(m.createdAt)} · à {money(m.price, m.currency)}{advisor ? ` · ${num(m.quantity, m.quantity % 1 ? 2 : 0)} titres` : ""}</small>
                    {m.note && <p>{m.note}</p>}
                  </div>
                  {advisor && <form action={deleteLiveTrade.bind(null, m.id)}><button className="lv-del" aria-label="Supprimer ce mouvement" title="Supprimer">×</button></form>}
                </li>
              ))}
            </ol>
          ) : <p className="mute">Le journal des achats et ventes s&apos;affichera ici.</p>}
        </section>
      )}

      {advisor && (tab === "portefeuille" || tab === "tout") && (
        <section className="panel" style={{ marginTop: 16 }}>
          <div className="phd"><h2>Publier un mouvement</h2><span className="mute sm">Achat ou vente sur notre portefeuille, avec alerte aux membres</span></div>
          <LiveTradeForm />
        </section>
      )}
      {advisor && (tab === "picks" || tab === "tout") && (
        <section className="panel" style={{ marginTop: 16 }}>
          <h2>Publier un stock pick</h2><p className="mute sm">Le pick du jour est choisi automatiquement chaque matin à 9 h. Vous pouvez aussi publier le vôtre, avec votre thèse et votre objectif.</p><CallForm />
        </section>
      )}

      <p className="note">Performance des stock picks depuis le cours du jour de publication ; performance du portefeuille sur 1 an pour les lignes détenues aujourd&apos;hui, pondérée par leur poids. Hors frais et dividendes. Tous nos anciens stock picks sont listés, gagnants comme perdants. Ces informations portent sur nos propres choix et ne constituent pas un conseil en investissement personnalisé. Les performances passées ne préjugent pas des performances futures ; investir en Bourse comporte un risque de perte en capital.</p>
    </div>
  );
}

function Line({ r, tab, showStatus, showW, showPru, advisor }: { r: Row; tab: Tab; showStatus: boolean; showW: boolean; showPru: boolean; advisor: boolean }) {
  const period = r.status === "Portefeuille" ? "sur 1 an" : "depuis l'achat";
  // Compte gratuit : un pick du moment ne montre rien ; une ligne du portefeuille garde sa performance (preuve), sans nom.
  const hidePerf = r.locked && r.status !== "Portefeuille";
  const tag = <span className={`sl-tag${r.status === "Pick du jour" ? " k" : ""}`}>{r.status}</span>;
  const who = r.locked ? (
    <span className="mp-as"><i className="lv-ghost-logo" style={{ width: 30, height: 30 }} /><span><b className="lv-blur" aria-hidden>Réservé</b><small className="lv-blur" aria-hidden>Action Premium</small><small className="sl-m">{r.status}</small></span></span>
  ) : (
    <Link href={`/actions/${encodeURIComponent(r.symbol)}${r.status === "Portefeuille" ? "" : "?onglet=analyse"}`} className="mp-as">
      <Logo symbol={r.symbol} name={r.name} src={market.logo(r.symbol)} size={30} />
      <span><b>{r.name}</b><small className={tab === "tout" ? "sl-d" : undefined}>{r.sub}</small>{tab === "tout" && <small className="sl-m">{r.status}</small>}</span>
    </Link>
  );
  return (
    <tr>
      <td>{who}</td>
      {showStatus && <td className="sl-d">{tag}</td>}
      {showW && <td className="sl-d">{r.weight != null && !r.locked ? <span className="mp-wv">{pct(r.weight, 0, false)}<i><b style={{ width: `${Math.round(r.weight * 100)}%` }} /></i></span> : "—"}</td>}
      {showPru && <td className="sl-d">{r.pru != null && !r.locked ? money(r.pru, r.currency) : "—"}</td>}
      <td>{hidePerf ? <span className="mute">🔒</span> : <><span className={tone(r.perf)}>{pct(r.perf)}</span><small className="sl-per">{period}</small></>}</td>
      <td>{hidePerf ? "" : r.closed ? <span className="mute sm">clôturé</span> : <span className={tone(r.day)}>{pct(r.day, 1)}</span>}</td>
      {advisor && tab !== "portefeuille" && <td className="sl-d">{r.edit && r.status !== "Portefeuille" ? <Link className="sm mute" href={r.edit}>Modifier</Link> : null}</td>}
    </tr>
  );
}
