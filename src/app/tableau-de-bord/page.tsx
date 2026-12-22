import Link from "next/link";
import { Suspense } from "react";
import { asc, eq, inArray } from "drizzle-orm";
import { isPremium, requireMember } from "@/lib/billing";
import { allPicks } from "@/lib/picks";
import { market } from "@/lib/market";
import { BlurList } from "@/components/BlurList";
import { getDb, schema } from "@/db";
import { positionsFrom } from "@/lib/portfolio";
import { portfolioStats } from "@/lib/stats";
import { money, pct, tone } from "@/lib/format";
import { BalanceCard } from "@/components/PortfolioHero";
import { AddStockDialog } from "@/components/AddStockDialog";
import { Logo } from "@/components/Logo";
import { MobileHome } from "@/components/MobileHome";
import { Positions } from "@/components/Positions";
import { livePortfolio, unseenLive } from "@/lib/live";

export const metadata = { title: "Tableau de bord" };

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ pf?: string }> }) {
  const user = await requireMember();
  const premium = isPremium(user);
  const db = await getDb();
  const pfs = await db.select({ id: schema.portfolios.id, name: schema.portfolios.name }).from(schema.portfolios).where(eq(schema.portfolios.userId, user.id)).orderBy(asc(schema.portfolios.createdAt));
  const txs = pfs.length ? await db.select().from(schema.transactions).where(inArray(schema.transactions.portfolioId, pfs.map((p) => p.id))) : [];
  const s = await portfolioStats(txs);
  const { base, rows, total, cost } = s;

  // Téléphone : un seul portefeuille au choix (?pf=), ou « Total » (?pf=total, et par défaut dès qu'il y en a plusieurs). L'ordinateur affiche toujours tous les portefeuilles réunis.
  const { pf } = await searchParams;
  const current = pfs.find((p) => p.id === pf) ?? (pfs.length === 1 && pf !== "total" ? pfs[0] : undefined);
  const unit = new Map(rows.map((r) => [r.symbol, r.quantity ? r.value / r.quantity : 0]));
  const mpfs = pfs.map((p) => ({ ...p, value: money(positionsFrom(txs.filter((t) => t.portfolioId === p.id)).reduce((v, x) => v + x.quantity * (unit.get(x.symbol) ?? 0), 0), base, 0) }));
  const mtxs = current && pfs.length > 1 ? txs.filter((t) => t.portfolioId === current.id) : txs;
  const ms = mtxs === txs ? s : await portfolioStats(mtxs);

  const liveNew = await unseenLive(user, premium).catch(() => 0);

  const gain = total - cost, dayPct = total ? s.day / (total - s.day) : null;
  return (<>
    <MobileHome portfolios={mpfs} total={money(total, base, 0)} current={current} txs={mtxs} stats={ms} premium={premium}
      news={<Suspense fallback={<p className="mute">Chargement…</p>}><MyNews symbols={ms.rows.slice(0, 6).map((r) => r.symbol)} /></Suspense>} />
    <div className="wrap only-d">
      <div className="dc-top">
        <BalanceCard curves={s.curves} perfs={s.perfs} total={total} currency={base} dayEur={s.day} />
        <Positions base={base} limit={3}
          actions={pfs.length ? <AddStockDialog portfolios={pfs} className="hold-add">+ Ajouter</AddStockDialog> : <Link className="hold-add" href="/portefeuilles">+ Créer un portefeuille</Link>}
          rows={rows.map((r) => ({ symbol: r.symbol, name: r.name, logo: r.logo, price: r.price * r.rate, currency: base, weight: total ? r.value / total : 0, dayPct: r.day, dayEur: (r.value * r.day) / (1 + r.day) || 0, totPct: r.cost ? r.value / r.cost - 1 : null, totEur: r.gain }))} />
      </div>

      <div className="dc-two">
        <section className="panel">
          <div className="phd"><h2>Nos stock picks</h2>{premium && <Link href="/stock-picks?onglet=picks">Tout voir</Link>}</div>
          {premium ? (
            <Suspense fallback={<p className="mute">Chargement…</p>}>
              <span className="mp-lab">Stock pick du jour</span>
              <DayPick />
              <span className="mp-lab">Top picks de la semaine</span>
              <WeekPicks />
            </Suspense>
          ) : <BlurList title="Le stock pick du jour et nos 7 top picks de la semaine" rows={7} />}
        </section>
        <section className="panel">
          <div className="phd">
            <h2 className="dp-h">Notre portefeuille <span className="lv-live"><i />En direct</span></h2>
            {premium ? <span className="mp-act">{liveNew > 0 && <em className="nbadge">{liveNew > 9 ? "9+" : liveNew} nouveau{liveNew > 1 ? "x" : ""}</em>}<Link href="/stock-picks?onglet=portefeuille">Tout voir</Link></span> : <span className="plock-tag">PREMIUM</span>}
          </div>
          {premium ? (
            <Suspense fallback={<p className="mute">Chargement…</p>}><OurPortfolio /></Suspense>
          ) : <BlurList title="Nos achats et ventes en temps réel, avec le poids de chaque ligne" rows={7} />}
        </section>
      </div>

      <section className="panel" style={{ marginTop: 16 }}>
        <div className="phd"><h2>Actualités de mes actions</h2></div>
        <Suspense fallback={<p className="mute">Chargement…</p>}><MyNews symbols={rows.slice(0, 6).map((r) => r.symbol)} /></Suspense>
      </section>
    </div>
  </>);
}

/** Dernières actualités des lignes du client (les 6 plus grosses), les plus récentes d'abord. */
async function MyNews({ symbols }: { symbols: string[] }) {
  if (!symbols.length) return <p className="mute">Les actualités de vos actions apparaîtront ici.</p>;
  const lists = await Promise.all(symbols.map((s) => market.news(s).then((n) => n.slice(0, 4).map((x) => ({ ...x, sym: s }))).catch(() => [])));
  const seen = new Set<string>();
  const items = lists.flat().filter((n) => n.title && !seen.has(n.title) && seen.add(n.title)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  if (!items.length) return <p className="mute">Aucune actualité récente sur vos actions.</p>;
  return (
    <div className="mn-list">
      {items.map((n, i) => (
        <a key={i} className="mn" href={n.url || `/actions/${encodeURIComponent(n.sym)}?onglet=actualites`} target={n.url ? "_blank" : undefined} rel="noreferrer">
          <small>{n.sym.split(".")[0]}{n.source ? ` · ${n.source}` : ""} · {new Date(n.date + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}</small>
          <span>{n.title}</span>
        </a>
      ))}
    </div>
  );
}

/** Le pick le plus récent (publié chaque matin à 9 h). */
async function DayPick() {
  const [t] = (await allPicks()).filter((r) => r.fresh);
  if (!t) return <p className="mute">Le premier stock pick est en préparation.</p>;
  return (
    <Link className="toppick" href={`/actions/${encodeURIComponent(t.symbol)}?onglet=analyse`}>
      <span className="withlogo"><Logo symbol={t.symbol} name={t.name} src={market.logo(t.symbol)} size={40} /><span><b>{t.name}</b><small>{t.symbol}</small></span></span>
      <p>{t.usd.title}</p>
      <span className="tpk-f">
        <span><b>{money(t.usd.now, t.usd.currency)}</b> <em className={tone(t.perf)}>{pct(t.perf)} depuis l&apos;annonce</em></span>
        {t.usd.target && <small>Objectif {money(t.usd.target, t.usd.currency)}</small>}
      </span>
    </Link>
  );
}

/** Les 7 derniers stock picks (un par jour sur la semaine). */
async function WeekPicks() {
  const week = (await allPicks()).filter((r) => r.fresh).slice(0, 7);
  if (!week.length) return <p className="mute">Les stock picks de la semaine apparaîtront ici.</p>;
  return (
    <div className="list">
      {week.map((c) => (
        <Link className="li" key={c.id} href={`/actions/${encodeURIComponent(c.symbol)}?onglet=analyse`}>
          <span className="withlogo"><Logo symbol={c.symbol} name={c.name} src={market.logo(c.symbol)} /><span><b>{c.name}</b><small>Annoncé le {c.createdAt.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "short", timeZone: "Asia/Dubai" })} à {money(c.usd.entry, c.usd.currency)}</small></span></span>
          <span />
          {c.targetPrice && c.entryPrice ? <span className="r"><b>{pct(c.targetPrice / c.entryPrice - 1)}</b><small>objectif · {money(c.usd.target, c.usd.currency)}</small></span> : <span className="r"><b>—</b><small>pas d&apos;objectif</small></span>}
        </Link>
      ))}
    </div>
  );
}

/** Notre portefeuille en direct : dernier mouvement publié, puis les lignes par poids (perf depuis l'achat). */
async function OurPortfolio() {
  const { positions, moves } = await livePortfolio();
  const m = moves[0];
  if (!positions.length && !m) return <p className="mute">Nos achats et ventes apparaîtront ici dès le premier mouvement publié.</p>;
  return (<>
    {m && (
      <Link className="dp-move" href="/stock-picks?vue=alertes">
        <span className={`lv-side ${m.side}`}>{m.side === "buy" ? "Achat" : "Vente"}</span>
        <span><b>{m.name}</b><small>{m.kind} · {m.createdAt.toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" })} · à {money(m.usd.price, m.usd.currency)}</small></span>
      </Link>
    )}
    <span className="mp-lab">Nos lignes</span>
    <div className="list">
      {positions.slice(0, 7).map((p) => (
        <Link className="li" key={p.symbol} href={`/actions/${encodeURIComponent(p.symbol)}`}>
          <span className="withlogo"><Logo symbol={p.symbol} name={p.name} src={market.logo(p.symbol)} /><span><b>{p.name}</b><small>{pct(p.weight, 0, false)} du portefeuille</small></span></span>
          <span />
          <span className="r"><b className={tone(p.perf)}>{pct(p.perf)}</b><small>depuis l&apos;achat</small></span>
        </Link>
      ))}
    </div>
  </>);
}
