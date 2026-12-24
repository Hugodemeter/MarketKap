import Link from "next/link";
import { isPremium, requireMember } from "@/lib/billing";
import { isAdvisor } from "@/lib/roles";
import { market } from "@/lib/market";
import { money, num, pct, tone } from "@/lib/format";
import { allPicks, type PickRow } from "@/lib/picks";
import { livePortfolio, markLiveSeen, type LiveMove } from "@/lib/live";
import { deleteLiveTrade, editPickNumbers } from "@/lib/actions";
import { CallForm } from "@/components/CallForm";
import { LiveTradeForm } from "@/components/LiveTradeForm";
import { AutoRefresh, NotifyBell } from "@/components/LiveWatcher";
import { PREMIUM, euro } from "@/lib/offers";
import { PremiumLock } from "@/components/PremiumLock";
import { Logo } from "@/components/Logo";
import { EditNumbersForm } from "@/components/EditNumbersForm";

// Rédaction par l'IA d'un pick publié : laisser jusqu'à 5 minutes.
export const maxDuration = 300;
export const dynamic = "force-dynamic";
export const metadata = { title: "Alertes" };

/**
 * Page Alertes (ex-Stock Picks), version S2 « deux colonnes » dans la DA de Découvrir (Hugo 22/12) :
 * à gauche les alertes d'achat (nos stock picks) en cartes avec leur jauge entrée → objectif, à droite le fil
 * « Notre portefeuille » (achats et ventes réels, avec leur P&L). Sur mobile, un sélecteur collé en haut affiche
 * l'une ou l'autre colonne (?vue=portefeuille ; l'ancien ?vue=alertes des notifications y mène aussi).
 */
const TABS = [["encours", "En cours"], ["anciennes", "Anciennes"]] as const;
/** Au départ : 5 alertes en cours (la grande carte + 4) et 3 mouvements du portefeuille ; « Voir tout » montre le reste (Hugo 23/12). */
const FIRST_ALERTS = 5, FIRST_MOVES = 3;
type Tab = (typeof TABS)[number][0];
type Row = {
  key: string; symbol: string; name: string; usd: PickRow["usd"]; currency: string; sub: string; day?: boolean; old?: boolean;
  entry: number; now: number; perf: number | null; target: number | null; closed?: boolean;
  /** compte gratuit : nom, logo et prix ne partent pas vers le navigateur */
  locked?: boolean; id: string; kind: "pick"; created: Date;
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

export default async function AlertesPage({ searchParams }: { searchParams: Promise<{ onglet?: string; vue?: string; tout?: string; mvts?: string }> }) {
  const user = await requireMember();
  const advisor = isAdvisor(user), premium = isPremium(user);
  const { onglet, vue, tout, mvts } = await searchParams;
  // Anciennes adresses : ?onglet=anciens, ?onglet=portefeuille (ex-Notre portefeuille), ?vue=alertes (notifications).
  const tab: Tab = onglet === "anciennes" || onglet === "anciens" ? "anciennes" : "encours";
  const allAlerts = tout === "1" || onglet === "toutes", allMoves = mvts === "tout";
  const pfView = vue === "portefeuille" || vue === "alertes" || onglet === "portefeuille";

  const [picks, live] = await Promise.all([allPicks(), livePortfolio()]);
  const fresh = picks.filter((r) => r.fresh);
  const old = picks.filter((r) => !r.fresh).sort((a, b) => b.perf - a.perf);
  if (premium) await markLiveSeen(user.id);
  const held = new Set(live.positions.map((p) => p.symbol));

  const perfs = picks.map((c) => c.perf).filter((v) => Number.isFinite(v));
  const avg = perfs.length ? perfs.reduce((a, b) => a + b, 0) / perfs.length : null;

  const toRow = (c: PickRow, isOld: boolean, day = false): Row => ({
    key: c.id, id: c.id, kind: "pick", created: c.createdAt, symbol: c.symbol, name: c.name, usd: c.usd, currency: c.currency, day, old: isOld,
    sub: c.status === "closed" ? `Clôturée · publiée en ${dMonth(c.createdAt)}` : isOld ? `Publiée en ${dMonth(c.createdAt)}` : day ? "" : `Alerte d'achat · ${dShort(c.createdAt)}`,
    entry: c.entryPrice, perf: c.perf, now: c.now, target: c.targetPrice ?? null, closed: c.status === "closed",
    locked: !premium && !isOld,
  });
  // Toutes les alertes en cours : les 7 du moment, puis les autres picks encore ouverts (hors anciens picks historiques).
  const open = [...fresh, ...picks.filter((c) => !c.fresh && c.status === "open" && c.source !== "legacy")];
  const current = open.map((c, i) => toRow(c, false, i === 0));
  const rows = tab === "anciennes" ? old.map((c) => toRow(c, true)) : allAlerts ? current : current.slice(0, FIRST_ALERTS);
  const hiddenAlerts = tab === "encours" && !allAlerts ? current.length - rows.length : 0;
  const counts: Record<Tab, number> = { encours: open.length, anciennes: old.length };

  const href = (o: { onglet?: Tab; pf?: boolean; tout?: boolean; mvts?: boolean }) => {
    const q = new URLSearchParams();
    const t = o.onglet ?? tab, v = o.pf ?? pfView;
    if (t !== "encours") q.set("onglet", t);
    if (v) q.set("vue", "portefeuille");
    if (o.tout ?? (o.onglet ? false : allAlerts)) q.set("tout", "1");
    if (o.mvts ?? allMoves) q.set("mvts", "tout");
    const s = q.toString();
    return s ? `?${s}` : "/stock-picks";
  };
  const recent = live.moves.filter((m) => Date.now() - m.createdAt.getTime() < 48 * 3600_000).length;
  const pool = premium ? live.moves.slice(0, 30) : live.moves.slice(0, 5);
  const moves = allMoves ? pool : pool.slice(0, FIRST_MOVES);
  const week = (d: Date) => Date.now() - d.getTime() < 7 * 86400_000;

  return (
    <div className="wrap sa" data-m={pfView ? "pf" : "al"}>
      {premium && <AutoRefresh seconds={30} />}

      <div className="sa-hd">
        <h1 id="sa-h1">Alertes <em className="sx-em">d&apos;achat</em></h1>
        <p>Une par jour à 9 h{avg != null && <> · <b className={tone(avg)}>{pct(avg)}</b> en moyenne depuis leur publication</>}</p>
      </div>
      <nav className="sa-chips" aria-label="Liste">
        {TABS.map(([k, l]) => <Link key={k} href={href({ onglet: k })} scroll={false} aria-current={k === tab ? "page" : undefined}>{l}<em>{counts[k]}</em></Link>)}
      </nav>
      <nav className="sa-seg" aria-label="Afficher">
        <Link href={href({ pf: false })} scroll={false} aria-current={!pfView ? "page" : undefined}>Alertes d&apos;achat <em>{fresh.length}</em></Link>
        <Link href={href({ pf: true })} scroll={false} aria-current={pfView ? "page" : undefined}><i className="sa-dot" />Notre portefeuille{premium && recent > 0 && <b className="sa-badge">{recent}</b>}</Link>
      </nav>

      <div className="sa-cols">
        <section className="sa-colA" aria-labelledby="sa-h1">
          {rows.length ? (
            <div className="sa-list">{rows.map((r) => <Card key={r.key} r={r} held={held.has(r.symbol)} advisor={advisor} />)}</div>
          ) : <p className="sa-empty">{tab === "anciennes" ? "Chaque nouvelle alerte fait sortir la plus ancienne des 7 alertes en cours, qui rejoint alors cette liste." : "La prochaine alerte sera publiée demain à 9 h."}</p>}
          {hiddenAlerts > 0 && (
            <Link className="sa-all" href={href({ tout: true })} scroll={false}>Voir tout <em>{current.length}</em><i aria-hidden="true">→</i></Link>
          )}
          {!premium && tab === "encours" && rows.length > 0 && (
            <div className="sa-lock"><PremiumLock compact title="Découvre quelles actions se cachent derrière" text="Chaque alerte dès sa publication, son analyse, son objectif, et nos achats et ventes en direct, avec une notification sur ton téléphone." /></div>
          )}
        </section>

        <section className="sa-feed" aria-labelledby="sa-pf">
          <div className="sa-fhd">
            <div><h2 id="sa-pf">Notre <em className="sx-em">portefeuille</em></h2><p className="sa-sub">Nos vrais achats et ventes, en direct.</p></div>
            <span className="sa-live"><i />En direct</span>
          </div>
          {moves.length ? (
            <ol className="sa-mvs">
              {moves.map((m, i) => (
                <Move key={m.id} m={m} advisor={advisor} locked={!premium}
                  label={i === 0 ? (week(m.createdAt) ? "Cette semaine" : "Plus tôt") : week(moves[i - 1].createdAt) && !week(m.createdAt) ? "Plus tôt" : undefined} />
              ))}
            </ol>
          ) : <p className="sa-empty">Nos achats et ventes s&apos;afficheront ici, au moment où nous les passons.</p>}
          {pool.length > moves.length && <Link className="sa-allsm" href={href({ mvts: true })} scroll={false}>Voir tout <em>{pool.length}</em> →</Link>}
          {premium && <div className="sa-push"><span><b>Alertes sur mon téléphone</b><small>Une notification à chaque achat ou vente</small></span><NotifyBell /></div>}
          {advisor && <div className="sa-more"><Link href="/admin/notre-portefeuille">Gérer comme un portefeuille →</Link></div>}
        </section>
      </div>

      {advisor && (
        <div className="sx-admin">
          <section className="panel">
            <div className="phd"><h2>Publier un mouvement</h2><span className="mute sm">Achat ou vente sur notre portefeuille, avec notification aux membres</span></div>
            <LiveTradeForm />
          </section>
          <section className="panel">
            <h2>Publier une alerte d&apos;achat</h2><p className="mute sm">L&apos;alerte du jour est choisie automatiquement chaque matin à 9 h. Vous pouvez aussi publier la vôtre, avec votre thèse et votre objectif.</p><CallForm />
          </section>
        </div>
      )}

      <p className="note sa-note">Performance des alertes depuis le cours du jour de publication ; performance du portefeuille depuis l&apos;achat, sur notre prix de revient. Les objectifs sont nos propres estimations, pas une garantie. Hors frais et dividendes. Toutes nos anciennes alertes sont listées, gagnantes comme perdantes. Ces informations portent sur nos propres choix et ne constituent pas un conseil en investissement personnalisé. Les performances passées ne préjugent pas des performances futures ; investir en Bourse comporte un risque de perte en capital.</p>

      {!premium && <Link className="sa-stk" href="/abonnement">Débloquer les noms · {euro(PREMIUM.daily)} / jour<i aria-hidden="true">→</i></Link>}
    </div>
  );
}

/** Admin : petit formulaire en ligne pour corriger le prix d'entrée et l'objectif d'une alerte. */
function EditNumbers({ r }: { r: Row }) {
  const fmt = (v?: number | null) => (v == null ? "" : String(Math.round(v * 100) / 100));
  return <EditNumbersForm action={editPickNumbers.bind(null, r.id)} name={r.name} pf={false} currency={r.currency}
    price={fmt(r.entry)} target={fmt(r.target)} more={`/actions/${encodeURIComponent(r.symbol)}?onglet=modifier#modifier`} />;
}

/** Jauge prix d'entrée → objectif, avec le « % du chemin ». Compte gratuit : les prix ne sont pas envoyés. */
function Gauge({ r }: { r: Row }) {
  const cur = (v: number) => (r.locked ? <b className="lv-blur" aria-hidden>000,00</b> : <b>{money(v, r.usd.currency)}</b>);
  const ok = r.target != null && r.target > r.entry && Number.isFinite(r.now);
  const g = ok ? Math.max(0, Math.min(1, (r.now - r.entry) / (r.target! - r.entry))) : 0;
  const below = ok && r.now < r.entry;
  const pos = `${(g * 100).toFixed(1)}%`;
  return (
    <div className="sa-gz">
      <div className="sa-tk" role="img" aria-label={!ok ? "Objectif à venir" : below ? "Cours sous le prix d'entrée" : `${Math.round(g * 100)} % du chemin vers l'objectif`}>
        {ok && <><b className={below ? "neg" : undefined} style={{ width: below ? "3%" : pos }} /><i style={{ left: pos }} /></>}
      </div>
      <div className="sa-gl">
        <span>Entrée {cur(r.usd.entry)}</span>
        {ok && <span className="sa-pth">{below ? "sous l'entrée" : g >= 1 ? "objectif atteint" : `${Math.round(g * 100)} % du chemin`}</span>}
        <span className="sa-gobj">Objectif {r.usd.target != null ? cur(r.usd.target) : <b>bientôt</b>}</span>
      </div>
    </div>
  );
}

function Card({ r, held, advisor }: { r: Row; held: boolean; advisor: boolean }) {
  const goal = r.target && r.entry ? r.target / r.entry - 1 : null;
  const left = r.target && Number.isFinite(r.now) && r.now > 0 ? r.target / r.now - 1 : null;
  const sub = <small>{r.day && <em className="sa-new">Nouveau</em>}{!r.locked && held && !r.closed && !r.old && <em className="sa-held">En portefeuille</em>}{r.day ? (dShort(r.created) === dShort(new Date()) ? "Aujourd'hui" : dShort(r.created)) : held && !r.locked && !r.old ? r.sub.replace("Alerte d'achat · ", "") : r.sub}</small>;
  const who = r.locked ? (
    <span className="sa-who"><img src="/brand/mk-logo.png" alt="" width={42} height={42} className="sa-mk" /><span><b className="lv-blur" aria-hidden>Réservé</b><span className="dx-sr">Alerte réservée aux membres Premium</span>{sub}</span></span>
  ) : (
    <Link href={`/actions/${encodeURIComponent(r.symbol)}`} className="sa-who">
      <Logo symbol={r.symbol} name={r.name} src={market.logo(r.symbol)} size={42} />
      <span><b>{r.name}</b>{sub}</span>
    </Link>
  );
  return (
    <article className={`sa-card${r.day ? " day" : ""}`}>
      <div className="sa-row">{who}{r.perf != null && Number.isFinite(r.perf) && <span className={`sa-gn ${tone(r.perf)}`}>{pct(r.perf)}</span>}</div>
      {!r.old && <Gauge r={r} />}
      <div className="sa-ft">
        {r.old ? <span>{r.closed ? "Clôturée" : "Depuis la publication"}</span> : <span>Objectif <b>{goal != null ? pct(goal) : "bientôt"}</b></span>}
        {!r.old && <span>Potentiel restant <b>{left == null ? "—" : left <= 0 ? "atteint" : pct(left, 0)}</b></span>}
      </div>
      {advisor && <div className="sa-adm"><EditNumbers r={r} /></div>}
    </article>
  );
}

function Move({ m, advisor, locked, label }: { m: LiveMove; advisor: boolean; locked?: boolean; label?: string }) {
  const buy = m.side === "buy";
  const fresh = Date.now() - m.createdAt.getTime() < 48 * 3600_000;
  const detail = `${m.kind}${m.weightAfter != null && m.kind !== "Vente totale" && m.kind !== "Vente" ? ` · ${pct(m.weightAfter, 0, false)} du portefeuille` : ""}`;
  return (
    <>
      {label && <li className="sa-lbl" aria-hidden>{label}</li>}
      <li className={`sa-mv${fresh ? " new" : ""}`}>
        {locked ? <img src="/brand/mk-logo.png" alt="" width={40} height={40} className="sa-mk" />
          : <Link href={`/actions/${encodeURIComponent(m.symbol)}`} aria-label={m.name} className="sa-ml"><Logo symbol={m.symbol} name={m.name} src={market.logo(m.symbol)} size={30} /></Link>}
        <div className="sa-mb">
          <div className="sa-mh"><span className={buy ? "buy" : "sell"}>{buy ? "Achat" : "Vente"}</span><time dateTime={m.createdAt.toISOString()}>{at(m.createdAt)}</time></div>
          {locked ? <b className="lv-blur" aria-hidden>Action Premium</b> : <><b>{m.name}</b> <span className="mute">à {money(m.usd.price, m.usd.currency)}</span></>}
          <p>{locked ? m.kind : detail}{advisor ? ` · ${num(m.quantity, m.quantity % 1 ? 2 : 0)} titres` : ""}{!locked && m.note ? ` · ${m.note}` : ""}</p>
        </div>
        <div className="sa-mr">
          {m.pnl != null && <><span className={`sa-gn ${tone(m.pnl)}`}>{pct(m.pnl)}</span><small>{m.realized ? "réalisé" : "depuis l'achat"}</small></>}
          {advisor && <form action={deleteLiveTrade.bind(null, m.id)}><button className="lv-del" aria-label="Supprimer ce mouvement" title="Supprimer">×</button></form>}
        </div>
      </li>
    </>
  );
}
