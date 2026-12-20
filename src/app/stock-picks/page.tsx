import Link from "next/link";
import { isPremium, requireMember } from "@/lib/billing";
import { isAdvisor } from "@/lib/roles";
import { market } from "@/lib/market";
import { money, num, pct, tone } from "@/lib/format";
import { allPicks, type PickRow } from "@/lib/picks";
import { livePortfolio, markLiveSeen } from "@/lib/live";
import { deleteLiveTrade, editLiveNumbers, editPickNumbers } from "@/lib/actions";
import { getDb, schema } from "@/db";
import { like } from "drizzle-orm";
import { CallForm } from "@/components/CallForm";
import { LiveTradeForm } from "@/components/LiveTradeForm";
import { AutoRefresh, NotifyButton } from "@/components/LiveWatcher";
import { PremiumLock } from "@/components/PremiumLock";
import { Logo } from "@/components/Logo";
import { EditNumbersForm } from "@/components/EditNumbersForm";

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
  weight?: number; pru?: number; perf: number | null; now: number; target: number | null; closed?: boolean;
  /** compte gratuit : nom, logo et cours ne partent pas vers le navigateur */
  locked?: boolean; id?: string; entry?: number;
};

const dShort = (d: Date) => d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "Asia/Dubai" });
const dMonth = (d: Date) => d.toLocaleDateString("fr-FR", { month: "short", year: "numeric", timeZone: "Asia/Dubai" });
const at = (d: Date) => d.toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });
const avg = (a: number[]) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : null);

export default async function StockPicksPage({ searchParams }: { searchParams: Promise<{ onglet?: string }> }) {
  const user = await requireMember();
  const advisor = isAdvisor(user), premium = isPremium(user);
  const { onglet } = await searchParams;
  const tab: Tab = TABS.some(([k]) => k === onglet) ? (onglet as Tab) : "tout";

  const [picks, live, pfTargets] = await Promise.all([allPicks(), livePortfolio(), lineTargets()]);
  const fresh = picks.filter((r) => r.fresh);
  const old = picks.filter((r) => !r.fresh).sort((a, b) => b.perf - a.perf);
  // Objectif d'une ligne du portefeuille : celui du stock pick en cours sur la même action, s'il y en a un.
  // Objectif fixé par l'admin sur la ligne en priorité.
  const targetOf = new Map(picks.filter((r) => r.status === "open" && r.targetPrice).map((r) => [r.symbol, r.targetPrice as number]));
  for (const [k, v] of pfTargets) targetOf.set(k, v);
  // Carte « sur 12 mois » (Hugo 20/12) : moyenne de la variation de cours sur 12 mois de chaque action sélectionnée (une fois par action).
  const y1 = (await Promise.all([...new Set(picks.map((r) => r.symbol))].map((sym) => perf1y(sym)))).filter((v): v is number => v != null);
  const yearAvg = avg(y1);
  if (premium) await markLiveSeen(user.id);

  
  const pfRows: Row[] = live.positions.map((p) => ({
    key: `pf-${p.symbol}`, symbol: p.symbol, name: p.name, status: "Portefeuille", currency: p.currency,
    sub: `${pct(p.weight, 0, false)} du portefeuille`, weight: p.weight, pru: p.avgCost, perf: p.perf, now: p.now, target: targetOf.get(p.symbol) ?? null, locked: !premium,
  }));
  const pickRow = (c: PickRow, status: Status): Row => ({
    key: `pk-${c.id}`, symbol: c.symbol, name: c.name, status, currency: c.currency,
    sub: c.status === "closed" ? `clôturé · publié en ${dMonth(c.createdAt)}` : status === "Ancien pick" ? `publié en ${dMonth(c.createdAt)}` : `publié le ${dShort(c.createdAt)}`,
    perf: c.perf, now: c.now, target: c.targetPrice ?? null, closed: c.status === "closed",
    locked: !premium && status !== "Ancien pick", id: c.id, entry: c.entryPrice,
  });
  const freshRows = fresh.map((c, i) => pickRow(c, i === 0 ? "Pick du jour" : "Pick"));
  const oldRows = old.map((c) => pickRow(c, "Ancien pick"));
  const rows = tab === "portefeuille" ? pfRows : tab === "picks" ? freshRows : tab === "anciens" ? oldRows : [...freshRows.slice(0, 1), ...pfRows, ...freshRows.slice(1)];

  const NOTE: Record<Tab, string> = {
    tout: "Les lignes de notre portefeuille et nos stock picks du moment. Chaque performance précise sa période : depuis l'achat pour le portefeuille, depuis la publication pour un pick.",
    portefeuille: "Ce que nous détenons vraiment : poids, prix de revient et performance depuis l'achat. Les quantités ne sont jamais montrées.",
    picks: "Les 7 derniers stock picks, le pick du jour en premier, avec leur performance depuis la publication et leur objectif.",
    anciens: "Tous nos anciens stock picks, gagnants comme perdants, du plus performant au moins performant, depuis la publication.",
  };
  const EMPTY: Record<Tab, string> = {
    tout: "Rien à afficher pour l'instant.",
    portefeuille: "Aucune ligne publiée pour l'instant. Les positions apparaîtront ici dès le premier achat.",
    picks: "Le prochain stock pick sera publié demain à 9 h.",
    anciens: "Chaque nouveau pick fait sortir le plus ancien des 7 picks du moment, qui rejoint alors cette liste.",
  };
  const perfHead = tab === "portefeuille" ? "Depuis l'achat" : tab === "tout" ? "Performance" : "Depuis la publication";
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
      </div>

      <TopCards premium={premium} live={live} fresh={fresh} targetOf={targetOf} yearAvg={yearAvg} />

      {premium && <NotifyButton card />}

      <nav className="tabs co-tabs sl-tabs" aria-label="Vue">
        {TABS.map(([k, l]) => <Link key={k} className="btn" href={k === "tout" ? "/stock-picks" : `?onglet=${k}`} aria-current={k === tab ? "page" : undefined} scroll={false}>{l}</Link>)}
      </nav>
      <p className="mute sm sl-note">{NOTE[tab]}</p>

      <section className="mp-card sl-card">
        {rows.length ? (
          <table className="mp-t sl-t">
            <thead><tr>
              <th>Entreprise</th>{showStatus && <th className="sl-d">Statut</th>}{showW && <th className="sl-d">Poids</th>}{showPru && <th className="sl-d">PRU</th>}
              <th>{perfHead}</th><th>Objectif</th>{advisor && <th className="sl-d" />}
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

      <p className="note">Performance des stock picks depuis le cours du jour de publication ; performance du portefeuille depuis l&apos;achat, sur notre prix de revient. Les objectifs sont nos propres estimations, pas une garantie. Hors frais et dividendes. Tous nos anciens stock picks sont listés, gagnants comme perdants. Ces informations portent sur nos propres choix et ne constituent pas un conseil en investissement personnalisé. Les performances passées ne préjugent pas des performances futures ; investir en Bourse comporte un risque de perte en capital.</p>
    </div>
  );
}

/** Variation du cours sur 12 mois : dernière clôture contre la clôture d'il y a un an. */
async function perf1y(symbol: string) {
  const bars = await market.history(symbol, 2).catch(() => []);
  if (bars.length < 2) return null;
  const from = new Date(Date.now() - 365.25 * 86400_000).toISOString().slice(0, 10);
  // clôture d'il y a un an (la dernière avant cette date ; la plus ancienne si l'action est plus jeune)
  const b0 = [...bars].reverse().find((b) => b.time <= from) ?? bars[0];
  const last = bars[bars.length - 1];
  return b0.close > 0 ? last.close / b0.close - 1 : null;
}

const goal = (from?: number | null, target?: number | null) => (from && target ? target / from - 1 : null);

/**
 * 3 cartes du haut (Hugo 20/12, style des MiniPicks) : notre dernier achat, notre dernier stock pick (perf + objectif),
 * et la performance moyenne des stock picks publiés sur les 12 derniers mois, depuis leur publication.
 * Comptes gratuits : nom et logo cachés, seul l'objectif en % reste lisible.
 */
function TopCards({ premium, live, fresh, targetOf, yearAvg }: { premium: boolean; live: Awaited<ReturnType<typeof livePortfolio>>; fresh: PickRow[]; targetOf: Map<string, number>; yearAvg: number | null }) {
  const buy = live.moves.find((m) => m.side === "buy");
  const held = buy ? live.positions.find((p) => p.symbol === buy.symbol) : undefined;
  const buyNow = held?.now ?? null;
  const buyPerf = buy && buyNow ? buyNow / buy.price - 1 : null;
  const buyGoal = buy ? goal(buy.price, targetOf.get(buy.symbol)) : null;
  const day = fresh[0];
  const obj = (v: number | null) => <span className="mini-obj">Objectif : {v != null ? <b className={tone(v)}>{pct(v)}</b> : <span className="mute">non fixé</span>}</span>;
  const lock = (k: string, v: number | null) => (
    <Link href="/abonnement" className="mini mini-lock"><span className="mini-k">{k}</span><i className="mini-dot" /><b className="mini-blur" aria-hidden>XXXX</b><small>Débloquer</small>{obj(v)}</Link>
  );
  const card = (k: string, sym: string, name: string, href: string, perf: number | null, g: number | null, when: string) => (
    <div className="mini mini-wrap"><Link href={href} className="mini-cover" aria-label={name} /><span className="mini-k">{k}</span><Logo symbol={sym} name={name} src={market.logo(sym)} size={28} /><b>{sym.split(".")[0]}</b><small className={tone(perf)}>{pct(perf)}<span className="mini-when"> {when}</span></small>{obj(g)}</div>
  );
  return (
    <div className="mini3 sl-top">
      {!buy ? <div className="mini"><span className="mini-k">Notre dernier achat</span><i className="mini-dot" /><b>Bientôt</b><small>dès le premier achat</small></div>
        : !premium ? lock("Notre dernier achat", buyGoal)
        : card("Notre dernier achat", buy.symbol, buy.name, `/actions/${encodeURIComponent(buy.symbol)}`, buyPerf, buyGoal, "depuis l'achat")}
      {!day ? <div className="mini"><span className="mini-k">Notre dernier stock pick</span><i className="mini-dot" /><b>À 9 h</b><small>chaque jour</small></div>
        : !premium ? lock("Notre dernier stock pick", goal(day.entryPrice, day.targetPrice))
        : card("Notre dernier stock pick", day.symbol, day.name, `/actions/${encodeURIComponent(day.symbol)}?onglet=analyse`, day.perf, goal(day.entryPrice, day.targetPrice), "depuis la publication")}
      <div className="mini sl-yr"><span className="mini-k">Nos stock picks sur 12 mois</span><b className={`sl-yr-v ${tone(yearAvg)}`}>{pct(yearAvg)}</b><small>en moyenne, depuis leur publication</small></div>
    </div>
  );
}

/** Objectifs posés par l'admin sur les lignes du portefeuille (app_settings pftarget:SYM). */
async function lineTargets() {
  const db = await getDb();
  const rows = await db.select().from(schema.appSettings).where(like(schema.appSettings.key, "pftarget:%")).catch(() => []);
  return rows.map((r) => [r.key.slice(9), Number(r.value)] as const).filter(([, v]) => v > 0);
}

/** Admin : petit formulaire en ligne pour corriger le prix d'achat et l'objectif (pick ou ligne du portefeuille). */
function EditNumbers({ r }: { r: Row }) {
  const pf = r.status === "Portefeuille";
  const fmt = (v?: number | null) => (v == null ? "" : String(Math.round(v * 100) / 100));
  return <EditNumbersForm action={pf ? editLiveNumbers.bind(null, r.symbol) : editPickNumbers.bind(null, r.id!)} name={r.name} pf={pf} currency={r.currency}
    price={fmt(pf ? r.pru : r.entry)} target={fmt(r.target)} more={pf ? undefined : `/actions/${encodeURIComponent(r.symbol)}?onglet=analyse#modifier`} />;
}

function Line({ r, tab, showStatus, showW, showPru, advisor }: { r: Row; tab: Tab; showStatus: boolean; showW: boolean; showPru: boolean; advisor: boolean }) {
  const period = r.status === "Portefeuille" ? "depuis l'achat" : "depuis la publication";
  const upside = r.target && Number.isFinite(r.now) && r.now > 0 ? r.target / r.now - 1 : null;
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
      <td>{who}{advisor && <span className="sl-m sl-ed-m"><EditNumbers r={r} /></span>}</td>
      {showStatus && <td className="sl-d">{tag}</td>}
      {showW && <td className="sl-d">{r.weight != null && !r.locked ? <span className="mp-wv">{pct(r.weight, 0, false)}<i><b style={{ width: `${Math.round(r.weight * 100)}%` }} /></i></span> : "—"}</td>}
      {showPru && <td className="sl-d">{r.pru != null && !r.locked ? money(r.pru, r.currency) : "—"}</td>}
      <td>{hidePerf ? <span className="mute">🔒</span> : <><span className={tone(r.perf)}>{pct(r.perf)}</span><small className="sl-per">{period}</small></>}</td>
      <td>{r.target == null ? <span className="mute">—</span>
        : r.locked ? (upside == null ? <span className="mute">🔒</span> : <span>{pct(upside, 0)}<small className="sl-per">de potentiel</small></span>)
        : <><span>{money(r.target, r.currency)}</span>{(r.closed || upside != null) && <small className="sl-per">{r.closed ? "clôturé" : upside! <= 0 ? "atteint" : <>{pct(upside, 0)}<span className="sl-d"> de potentiel</span></>}</small>}</>}</td>
      {advisor && <td className="sl-d"><EditNumbers r={r} /></td>}
    </tr>
  );
}
