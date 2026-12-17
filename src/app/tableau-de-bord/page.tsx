import Link from "next/link";
import { Suspense } from "react";
import { eq, inArray } from "drizzle-orm";
import { isPremium, requireMember } from "@/lib/billing";
import { allPicks } from "@/lib/picks";
import { market } from "@/lib/market";
import { BlurList } from "@/components/BlurList";
import { getDb, schema } from "@/db";
import { portfolioStats } from "@/lib/stats";
import { money, pct, tone } from "@/lib/format";
import { BalanceCard } from "@/components/PortfolioHero";
import { AddStockDialog } from "@/components/AddStockDialog";
import { Logo } from "@/components/Logo";
import { desc } from "drizzle-orm";
import { unseenLive } from "@/lib/live";

export const metadata = { title: "Tableau de bord" };

export default async function Dashboard() {
  const user = await requireMember();
  const premium = isPremium(user);
  const db = await getDb();
  const pfs = await db.select({ id: schema.portfolios.id, name: schema.portfolios.name }).from(schema.portfolios).where(eq(schema.portfolios.userId, user.id));
  const txs = pfs.length ? await db.select().from(schema.transactions).where(inArray(schema.transactions.portfolioId, pfs.map((p) => p.id))) : [];
  const s = await portfolioStats(txs);
  const { base, rows, total, cost } = s;

  const [lastMove] = premium ? await db.select().from(schema.liveTrades).orderBy(desc(schema.liveTrades.createdAt)).limit(1).catch(() => []) : [];
  const liveNew = await unseenLive(user, premium).catch(() => 0);

  const gain = total - cost, dayPct = total ? s.day / (total - s.day) : null;
  return (
    <div className="wrap">
      <div className="dc-top">
        <BalanceCard points={s.holdings} total={total} currency={base} dayPct={dayPct} dayEur={s.day} />
        <section className="mp-card" aria-label="Mes positions">
          <div className="mp-hd"><h2>Mes positions</h2><span className="mp-act">{pfs.length ? <AddStockDialog portfolios={pfs} className="hold-add">+ Ajouter</AddStockDialog> : <Link className="hold-add" href="/portefeuilles">+ Créer un portefeuille</Link>}<Link href="/portefeuilles">Tout voir →</Link></span></div>
          {rows.length ? (
            <table className="mp-t">
              <thead><tr><th>Action</th><th>Cours</th><th className="mp-w">Poids</th><th>P&amp;L</th></tr></thead>
              <tbody>
                {rows.slice(0, 5).map((r) => {
                  const w = total ? r.value / total : 0;
                  return (
                    <tr key={r.symbol}>
                      <td><Link href={`/actions/${encodeURIComponent(r.symbol)}`} className="mp-as"><Logo symbol={r.symbol} name={r.name} src={r.logo} size={30} /><span><b>{r.symbol.split(".")[0]}</b><small>{r.name}</small></span></Link></td>
                      <td>{money(r.price, r.currency)}</td>
                      <td className="mp-w"><span className="mp-wv">{pct(w, 0, false)}<i><b style={{ width: `${Math.round(w * 100)}%` }} /></i></span></td>
                      <td><span className={`mp-pl ${tone(r.gainPct)}`}>{pct(r.gainPct, 0)}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : <p className="mute">Vos positions apparaîtront ici dès votre première action ajoutée.</p>}
        </section>
      </div>

      <Link href="/notre-portefeuille" className="lv-bar">
        <span className="lv-live"><i />En direct</span>
        <b>Notre portefeuille</b>
        <span className="lv-bar-t">{!premium ? "Nos achats et ventes en temps réel" : lastMove ? `${lastMove.side === "buy" ? "Achat" : "Vente"} · ${lastMove.name} · ${lastMove.createdAt.toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" })}` : "Aucun mouvement publié pour l'instant"}</span>
        {premium ? liveNew > 0 && <em className="nbadge">{liveNew > 9 ? "9+" : liveNew} nouveau{liveNew > 1 ? "x" : ""}</em> : <span className="plock-tag">PREMIUM</span>}
        <span className="lv-arrow" aria-hidden="true">→</span>
      </Link>

      <div className="dc-two">
        <section className="panel">
          <div className="phd"><h2>Nos stock picks</h2>{premium && <Link href="/stock-picks">Tout voir</Link>}</div>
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
          <div className="phd"><h2>Actualités de mes actions</h2></div>
          <Suspense fallback={<p className="mute">Chargement…</p>}><MyNews symbols={rows.slice(0, 6).map((r) => r.symbol)} /></Suspense>
        </section>
      </div>
    </div>
  );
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
      <p>{t.title}</p>
      <span className="tpk-f">
        <span><b>{money(t.now, t.currency)}</b> <em className={tone(t.perf)}>{pct(t.perf)} depuis le pick</em></span>
        {t.targetPrice && <small>Objectif {money(t.targetPrice, t.currency)}</small>}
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
          <span className="withlogo"><Logo symbol={c.symbol} name={c.name} src={market.logo(c.symbol)} /><span><b>{c.name}</b><small>{c.createdAt.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "short", timeZone: "Asia/Dubai" })}</small></span></span>
          <span />
          <span className="r"><b className={tone(c.perf)}>{pct(c.perf)}</b><small>{money(c.now, c.currency)}</small></span>
        </Link>
      ))}
    </div>
  );
}
