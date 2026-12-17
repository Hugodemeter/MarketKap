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
import { Holdings } from "@/components/Holdings";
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
        <BalanceCard points={s.holdings} total={total} currency={base} dayPct={dayPct} />
        <section className="lime-card" aria-label="Méthode">
          <span className="lc-tag">MÉTHODE ✦</span>
          <div>
            <span>P&amp;L total</span>
            <div className={`lc-v ${tone(gain + s.realized) === "dn" ? "dn" : ""}`}>{gain + s.realized >= 0 ? "+" : "−"}{money(Math.abs(gain + s.realized), base)}</div>
            {cost > 0 && <span className="lc-pill">{pct(cost ? (gain + s.realized) / cost : null)} depuis l&apos;achat</span>}
          </div>
          <div className="lc-mini">
            <div><span>Lignes</span><b>{rows.length} sur 8-10</b></div>
            <div><span>Aujourd&apos;hui</span><b>{s.day >= 0 ? "+" : "−"}{money(Math.abs(s.day), base)}</b></div>
          </div>
        </section>
      </div>

      <Link href="/notre-portefeuille" className="lv-bar">
        <span className="lv-live"><i />En direct</span>
        <b>Notre portefeuille</b>
        <span className="lv-bar-t">{!premium ? "Nos achats et ventes en temps réel" : lastMove ? `${lastMove.side === "buy" ? "Achat" : "Vente"} · ${lastMove.name} · ${lastMove.createdAt.toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" })}` : "Aucun mouvement publié pour l'instant"}</span>
        {premium ? liveNew > 0 && <em className="nbadge">{liveNew > 9 ? "9+" : liveNew} nouveau{liveNew > 1 ? "x" : ""}</em> : <span className="plock-tag">PREMIUM</span>}
        <span className="lv-arrow" aria-hidden="true">→</span>
      </Link>

      <div className="dc-three eq">
        <section className="panel dc-hold">
          <Holdings currency={base} limit={5}
            add={pfs.length ? <AddStockDialog portfolios={pfs} className="hold-add">+ Ajouter</AddStockDialog> : <Link className="hold-add" href="/portefeuilles">+ Créer un portefeuille</Link>}
            rows={rows.map((r) => ({ symbol: r.symbol, name: r.name, logo: r.logo, quantity: r.quantity, value: r.value, dayEur: (r.value * r.day) / (1 + r.day) || 0, dayPct: r.day, totEur: r.gain, totPct: r.cost ? r.value / r.cost - 1 : null }))}
            total={{ dayEur: s.day, dayPct, totEur: gain + s.realized, totPct: cost ? (gain + s.realized) / cost : null, realized: s.realized }} />
        </section>
        <div className="panel">
          <div className="phd"><h2>Stock pick du jour</h2>{premium && <Link href="/stock-picks">Stock Picks</Link>}</div>
          {premium
            ? <Suspense fallback={<p className="mute">Chargement…</p>}><DayPick /></Suspense>
            : <BlurList title="Le stock pick du jour" />}
        </div>
        <div className="panel">
          <div className="phd"><h2>Top picks de la semaine</h2>{premium && <Link href="/stock-picks">Tout voir</Link>}</div>
          {premium
            ? <Suspense fallback={<p className="mute">Chargement…</p>}><WeekPicks /></Suspense>
            : <BlurList title="Nos 7 top picks de la semaine" rows={7} />}
        </div>
      </div>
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
