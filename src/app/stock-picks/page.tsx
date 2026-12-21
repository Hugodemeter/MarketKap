import Link from "next/link";
import { isPremium, requireMember } from "@/lib/billing";
import { isAdvisor } from "@/lib/roles";
import { market } from "@/lib/market";
import { money, num, pct, tone } from "@/lib/format";
import { allPicks, type PickRow } from "@/lib/picks";
import { livePortfolio, markLiveSeen, type LiveMove } from "@/lib/live";
import { deleteLiveTrade, editLiveNumbers, editPickNumbers } from "@/lib/actions";
import { getDb, schema } from "@/db";
import { like } from "drizzle-orm";
import { CallForm } from "@/components/CallForm";
import { LiveTradeForm } from "@/components/LiveTradeForm";
import { AutoRefresh, NotifyBell } from "@/components/LiveWatcher";
import { PremiumLock } from "@/components/PremiumLock";
import { Logo } from "@/components/Logo";
import { EditNumbersForm } from "@/components/EditNumbersForm";

// Rédaction par l'IA d'un pick publié : laisser jusqu'à 5 minutes.
export const maxDuration = 300;
export const dynamic = "force-dynamic";
export const metadata = { title: "Stock Picks" };

/**
 * Page Stock Picks, version « deux colonnes » (Hugo 21/12) : à gauche les opportunités et la distance
 * à leur objectif (jauge prix d'entrée → cours → objectif), à droite le fil des alertes d'achat et de vente.
 * Sur mobile, un sélecteur Opportunités / Alertes affiche l'une ou l'autre colonne.
 */
const TABS = [["picks", "Stock picks"], ["portefeuille", "En portefeuille"], ["anciens", "Anciens picks"]] as const;
type Tab = (typeof TABS)[number][0];
type Kind = "pf" | "pick" | "old";
type Row = {
  key: string; symbol: string; name: string; kind: Kind; day?: boolean; sub: string; currency: string;
  /** prix de départ de la jauge : cours de publication (pick) ou prix de revient (portefeuille) */
  entry: number; now: number; perf: number | null; target: number | null; closed?: boolean; weight?: number;
  /** compte gratuit : nom, logo et cours ne partent pas vers le navigateur */
  locked?: boolean; id?: string;
};

const dShort = (d: Date) => d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "Asia/Dubai" });
const dMonth = (d: Date) => d.toLocaleDateString("fr-FR", { month: "short", year: "numeric", timeZone: "Asia/Dubai" });
const at = (d: Date) => {
  const p = (x: Date) => x.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" });
  const h = d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" }).replace(":", " h ");
  if (p(d) === p(new Date())) return `Aujourd'hui · ${h}`;
  if (p(d) === p(new Date(Date.now() - 86400_000))) return `Hier · ${h}`;
  return `${d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "Europe/Paris" })} · ${h}`;
};

export default async function StockPicksPage({ searchParams }: { searchParams: Promise<{ onglet?: string; vue?: string }> }) {
  const user = await requireMember();
  const advisor = isAdvisor(user), premium = isPremium(user);
  const { onglet, vue } = await searchParams;
  const tab: Tab = TABS.some(([k]) => k === onglet) ? (onglet as Tab) : "picks";

  const [picks, live, pfTargets] = await Promise.all([allPicks(), livePortfolio(), lineTargets()]);
  const fresh = picks.filter((r) => r.fresh);
  const old = picks.filter((r) => !r.fresh).sort((a, b) => b.perf - a.perf);
  // Objectif d'une ligne du portefeuille : celui fixé par l'admin sur la ligne, sinon celui du stock pick en cours sur la même action.
  const targetOf = new Map(picks.filter((r) => r.status === "open" && r.targetPrice).map((r) => [r.symbol, r.targetPrice as number]));
  for (const [k, v] of pfTargets) targetOf.set(k, v);
  if (premium) await markLiveSeen(user.id);

  const pfRows: Row[] = live.positions.map((p) => ({
    key: `pf-${p.symbol}`, symbol: p.symbol, name: p.name, kind: "pf", currency: p.currency,
    sub: `${pct(p.weight, 0, false)} du portefeuille`, weight: p.weight, entry: p.avgCost, perf: p.perf, now: p.now,
    target: targetOf.get(p.symbol) ?? null, locked: !premium,
  }));
  const pickRow = (c: PickRow, kind: Kind, day = false): Row => ({
    key: `pk-${c.id}`, symbol: c.symbol, name: c.name, kind, day, currency: c.currency,
    sub: c.status === "closed" ? `clôturé · publié en ${dMonth(c.createdAt)}` : kind === "old" ? `publié en ${dMonth(c.createdAt)}` : `publié le ${dShort(c.createdAt)}`,
    entry: c.entryPrice, perf: c.perf, now: c.now, target: c.targetPrice ?? null, closed: c.status === "closed",
    locked: !premium && kind !== "old", id: c.id,
  });
  const rows = tab === "portefeuille" ? pfRows : tab === "anciens" ? old.map((c) => pickRow(c, "old")) : fresh.map((c, i) => pickRow(c, "pick", i === 0));
  const held = new Set(live.positions.map((p) => p.symbol));

  const NOTE: Record<Tab, string> = {
    picks: "Les 7 derniers stock picks, le pick du jour en premier. La jauge va du cours de publication à notre objectif.",
    portefeuille: "Ce que nous détenons vraiment. La jauge va de notre prix de revient à l'objectif ; les quantités ne sont jamais montrées.",
    anciens: "Tous nos anciens stock picks, gagnants comme perdants, du plus performant au moins performant.",
  };
  const EMPTY: Record<Tab, string> = {
    picks: "Le prochain stock pick sera publié demain à 9 h.",
    portefeuille: "Aucune ligne publiée pour l'instant. Les positions apparaîtront ici dès le premier achat.",
    anciens: "Chaque nouveau pick fait sortir le plus ancien des 7 picks du moment, qui rejoint alors cette liste.",
  };
  const href = (o: { onglet?: string; vue?: string }) => {
    const q = new URLSearchParams();
    const t = o.onglet ?? tab, v = o.vue ?? (vue === "alertes" ? "alertes" : "");
    if (t !== "picks") q.set("onglet", t);
    if (v) q.set("vue", v);
    const s = q.toString();
    return s ? `?${s}` : "/stock-picks";
  };
  const recent = live.moves.filter((m) => Date.now() - m.createdAt.getTime() < 48 * 3600_000).length;
  const mobileView = vue === "alertes" ? "al" : "op";

  return (
    <div className="wrap sl sx">
      {premium && <AutoRefresh seconds={30} />}
      <div className="pagehd">
        <div>
          <h1 className="lv-h">Stock <em className="sx-em">Picks</em> <span className="lv-live"><i />En direct</span></h1>
          <p className="mute">Nos opportunités et la distance qui les sépare de leur objectif, à côté du fil de nos alertes d&apos;achat et de vente.</p>
        </div>
        {premium && <NotifyBell />}
      </div>

      <nav className="sx-switch" aria-label="Afficher">
        <Link href={href({ vue: "" })} scroll={false} aria-current={mobileView === "op" ? "page" : undefined}>Opportunités</Link>
        <Link href={href({ vue: "alertes" })} scroll={false} aria-current={mobileView === "al" ? "page" : undefined}>Alertes{premium && recent > 0 && <i className="sx-badge">{recent}</i>}</Link>
      </nav>

      <div className="sx-grid" data-m={mobileView}>
        <section className="sx-card sx-ops">
          <div className="sx-hd">
            <h2>Opportunités</h2>
            <nav className="sx-tabs" aria-label="Liste">
              {TABS.map(([k, l]) => <Link key={k} href={href({ onglet: k })} scroll={false} aria-current={k === tab ? "page" : undefined}>{l}</Link>)}
            </nav>
          </div>
          <p className="sx-note">{NOTE[tab]}</p>
          {rows.length ? rows.map((r) => <Line key={r.key} r={r} held={held.has(r.symbol)} advisor={advisor} />) : <p className="sx-empty mute">{EMPTY[tab]}</p>}
          {!premium && tab !== "anciens" && rows.length > 0 && (
            <div className="sx-lock"><PremiumLock compact title="Voyez les actions et nos objectifs" text="Le pick du jour et les 7 picks du moment, les actions de notre portefeuille avec leur poids et nos prix d'achat, et une alerte dès qu'un mouvement est publié." /></div>
          )}
        </section>

        <section className="sx-card sx-feed">
          <div className="sx-hd">
            <h2>Alertes</h2>
            <small className="mute">achats et ventes de notre portefeuille</small>
          </div>
          {!premium ? (
            <>
              {live.moves.length > 0 && <ol className="sx-alerts">{live.moves.slice(0, 5).map((m) => <Alert key={m.id} m={m} advisor={false} locked />)}</ol>}
              <div className="sx-lock"><PremiumLock compact title="Nos alertes d'achat et de vente" text="Chaque achat et chaque vente de notre portefeuille, au moment où nous le faisons, avec une notification sur votre téléphone." /></div>
            </>
          ) : live.moves.length ? (
            <ol className="sx-alerts">
              {live.moves.slice(0, 30).map((m) => <Alert key={m.id} m={m} advisor={advisor} />)}
            </ol>
          ) : <p className="sx-empty mute">Nos alertes d&apos;achat et de vente s&apos;afficheront ici, au moment où nous les passons.</p>}
          {advisor && <div className="sx-foot"><Link href="/admin/notre-portefeuille" className="mute sm">Gérer comme un portefeuille →</Link></div>}
        </section>
      </div>

      {advisor && (
        <div className="sx-admin">
          <section className="panel">
            <div className="phd"><h2>Publier une alerte</h2><span className="mute sm">Achat ou vente sur notre portefeuille, avec notification aux membres</span></div>
            <LiveTradeForm />
          </section>
          <section className="panel">
            <h2>Publier un stock pick</h2><p className="mute sm">Le pick du jour est choisi automatiquement chaque matin à 9 h. Vous pouvez aussi publier le vôtre, avec votre thèse et votre objectif.</p><CallForm />
          </section>
        </div>
      )}

      <p className="note">Performance des stock picks depuis le cours du jour de publication ; performance du portefeuille depuis l&apos;achat, sur notre prix de revient. Les objectifs sont nos propres estimations, pas une garantie. Hors frais et dividendes. Tous nos anciens stock picks sont listés, gagnants comme perdants. Ces informations portent sur nos propres choix et ne constituent pas un conseil en investissement personnalisé. Les performances passées ne préjugent pas des performances futures ; investir en Bourse comporte un risque de perte en capital.</p>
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
  const pf = r.kind === "pf";
  const fmt = (v?: number | null) => (v == null ? "" : String(Math.round(v * 100) / 100));
  return <EditNumbersForm action={pf ? editLiveNumbers.bind(null, r.symbol) : editPickNumbers.bind(null, r.id!)} name={r.name} pf={pf} currency={r.currency}
    price={fmt(r.entry)} target={fmt(r.target)} more={pf ? undefined : `/actions/${encodeURIComponent(r.symbol)}?onglet=analyse#modifier`} />;
}

/** Jauge prix d'entrée → cours → objectif. Sous le prix d'entrée, le curseur reste au départ. */
function Gauge({ r }: { r: Row }) {
  const cur = (v: number) => money(v, r.currency);
  if (r.target == null || !(r.target > r.entry)) {
    return <div className="sx-gl"><span>{r.kind === "pf" ? "PRU" : "Entrée"} <b>{cur(r.entry)}</b></span><span>Cours <b>{Number.isFinite(r.now) ? cur(r.now) : "—"}</b></span><span>Objectif <b>{r.target != null ? cur(r.target) : "à venir"}</b></span></div>;
  }
  const g = Math.max(0, Math.min(1, (r.now - r.entry) / (r.target - r.entry)));
  const below = r.now < r.entry;
  const pos = `${(g * 100).toFixed(1)}%`;
  const shift = below || g < 0.2 ? "-7px" : g > 0.8 ? "calc(-100% + 7px)" : "-50%";
  return (
    <>
      <div className="sx-gauge" role="img" aria-label={below ? "Cours sous le prix d'entrée" : `${Math.round(g * 100)} % du chemin vers l'objectif`}>
        <b className={below ? "neg" : undefined} style={{ width: below ? "3%" : pos }} />
        <i style={{ left: pos }} />
        <u style={{ left: pos, transform: `translateX(${shift})` }}>{below ? (r.kind === "pf" ? "sous notre prix de revient" : "sous le prix d'entrée") : g >= 1 ? "objectif atteint" : `${Math.round(g * 100)} % du chemin`}</u>
      </div>
      <div className="sx-gl"><span>{r.kind === "pf" ? "PRU" : "Entrée"} <b>{cur(r.entry)}</b></span><span>Cours <b>{cur(r.now)}</b></span><span>Objectif <b>{cur(r.target)}</b></span></div>
    </>
  );
}

function Line({ r, held, advisor }: { r: Row; held: boolean; advisor: boolean }) {
  const upside = r.target && Number.isFinite(r.now) && r.now > 0 ? r.target / r.now - 1 : null;
  const goal = r.target && r.entry ? r.target / r.entry - 1 : null;
  const period = r.kind === "pf" ? "depuis l'achat" : "depuis le pick";
  if (r.locked) {
    // Compte gratuit : ni nom ni cours ; l'objectif en % et la performance restent lisibles pour donner envie (Hugo 21/12).
    return (
      <div className="sx-row">
        <span className="mp-as"><i className="lv-ghost-logo" style={{ width: 34, height: 34 }} /><span><b className="lv-blur" aria-hidden>Réservé</b><small className="lv-blur" aria-hidden>Action Premium</small></span></span>
        <div className="sx-gw"><div className="sx-gl"><span>Objectif <b>{goal != null ? pct(goal, 0) : "à venir"}</b></span></div></div>
        <div className="sx-perf">{r.perf != null ? <><b className={tone(r.perf)}>{pct(r.perf)}</b><small>{period}</small></> : <span className="mute">🔒</span>}</div>
      </div>
    );
  }
  const link = `/actions/${encodeURIComponent(r.symbol)}${r.kind === "pf" ? "" : "?onglet=analyse"}`;
  return (
    <div className="sx-row">
      <div className="sx-who">
        <Link href={link} className="mp-as">
          <Logo symbol={r.symbol} name={r.name} src={market.logo(r.symbol)} size={34} />
          <span>
            <b>{r.name}</b>
            <small>{r.day && <em className="sx-day">Pick du jour</em>}{r.kind !== "pf" && held && !r.closed && <em className="sx-held">En portefeuille</em>}{r.sub}</small>
          </span>
        </Link>
        {advisor && <EditNumbers r={r} />}
      </div>
      <div className="sx-gw"><Gauge r={r} /></div>
      <div className="sx-perf">
        <b className={tone(r.perf)}>{pct(r.perf)}</b>
        <small>{r.closed ? "clôturé" : upside == null ? period : upside <= 0 ? "objectif atteint" : `${pct(upside, 0)} restant`}</small>
      </div>
    </div>
  );
}

function Alert({ m, advisor, locked }: { m: LiveMove; advisor: boolean; locked?: boolean }) {
  const buy = m.side === "buy";
  const fresh = Date.now() - m.createdAt.getTime() < 48 * 3600_000;
  const detail = `${m.kind}${m.weightAfter != null && m.kind !== "Vente totale" && m.kind !== "Vente" ? ` · ${pct(m.weightAfter, 0, false)} du portefeuille` : ""}`;
  const pnl = m.pnl != null && (
    <div className="sx-pnl"><b className={tone(m.pnl)}>{pct(m.pnl)}</b><small>{m.realized ? "réalisé" : "depuis l'achat"}</small></div>
  );
  const head = <div className="sx-at"><span className={`sx-tag ${buy ? "buy" : "sell"}`}>{buy ? "Achat" : "Vente"}</span><time dateTime={m.createdAt.toISOString()}>{at(m.createdAt)}</time></div>;
  if (locked) {
    // Compte gratuit : nom, logo, prix et commentaire ne partent pas ; seuls le type, la date et le P&L restent lisibles.
    return (
      <li className={fresh ? "new" : undefined}>
        <i className="lv-ghost-logo" style={{ width: 34, height: 34 }} />
        <div>{head}<b className="lv-blur" aria-hidden>Action Premium</b><p>{m.kind}</p></div>
        {pnl || <span />}
      </li>
    );
  }
  return (
    <li className={fresh ? "new" : undefined}>
      <Link href={`/actions/${encodeURIComponent(m.symbol)}`} aria-label={m.name}><Logo symbol={m.symbol} name={m.name} src={market.logo(m.symbol)} size={34} /></Link>
      <div>
        {head}
        <b>{m.name}</b> <span className="mute">à {money(m.price, m.currency)}</span>
        <p>{detail}{advisor ? ` · ${num(m.quantity, m.quantity % 1 ? 2 : 0)} titres` : ""}{m.note ? ` · ${m.note}` : ""}</p>
      </div>
      <div className="sx-side">
        {pnl}
        {advisor && <form action={deleteLiveTrade.bind(null, m.id)}><button className="lv-del" aria-label="Supprimer ce mouvement" title="Supprimer">×</button></form>}
      </div>
    </li>
  );
}
