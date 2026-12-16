import Link from "next/link";
import { Suspense } from "react";
import { desc, eq, inArray, like } from "drizzle-orm";
import { isPremium, requireMember } from "@/lib/billing";
import { topPickOfWeek } from "@/lib/toppick";
import { PremiumLock } from "@/components/PremiumLock";
import { getDb, schema } from "@/db";
import { portfolioStats } from "@/lib/stats";
import { market } from "@/lib/market";
import { compact, money, num, pct, tone } from "@/lib/format";
import { BalanceCard } from "@/components/PortfolioHero";
import { Holdings } from "@/components/Holdings";
import { Donut, PALETTE } from "@/components/Viz";
import { AddStockDialog } from "@/components/AddStockDialog";
import { Logo } from "@/components/Logo";

export const metadata = { title: "Tableau de bord" };

export default async function Dashboard() {
  const user = await requireMember();
  const premium = isPremium(user);
  const db = await getDb();
  const pfs = await db.select({ id: schema.portfolios.id, name: schema.portfolios.name }).from(schema.portfolios).where(eq(schema.portfolios.userId, user.id));
  const txs = pfs.length ? await db.select().from(schema.transactions).where(inArray(schema.transactions.portfolioId, pfs.map((p) => p.id))) : [];
  const [s, calls] = await Promise.all([
    portfolioStats(txs),
    db.select().from(schema.calls).where(like(schema.calls.symbol, "%.%")).orderBy(desc(schema.calls.createdAt)).limit(3),
  ]);
  const callQuotes = await market.quotes([...new Set(calls.map((c) => c.symbol))]).catch(() => []);
  const qOf = Object.fromEntries(callQuotes.map((q) => [q.symbol, q]));
  const { base, rows, total, cost } = s;

  const gain = total - cost, dayPct = total ? s.day / (total - s.day) : null;
  return (
    <div className="wrap">
      <div className="dc-top">
        <BalanceCard points={s.holdings} total={total} currency={base} dayPct={dayPct}
          actions={<>
            {pfs.length ? <AddStockDialog portfolios={pfs} className="pill-btn dark">+ Ajouter</AddStockDialog> : <Link className="pill-btn dark" href="/portefeuilles">+ Créer un portefeuille</Link>}
            <Link className="pill-btn" href={pfs[0] ? `/portefeuilles/${pfs[0].id}` : "/portefeuilles"}>Mes transactions</Link>
          </>} />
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

      <div className="dc-three two">
        <section className="panel">
          <div className="phd"><h2>Répartition</h2><span className="mute sm">par secteur</span></div>
          {rows.length ? (
            <div className="donut dc-donut">
              <Donut parts={s.sectors} label={compact(total, base)} sub="investis" />
              <div className="dleg">{s.sectors.slice(0, 4).map(([n, v], i) => <div key={n}><i style={{ background: PALETTE[i % PALETTE.length] }} /><span>{n}</span><b>{pct(v / total, 0, false)}</b></div>)}</div>
            </div>
          ) : <p className="mute">La répartition s&apos;affichera avec vos premières positions.</p>}
        </section>
        <section className="panel dc-hold">
          <Holdings currency={base} limit={5}
            rows={rows.map((r) => ({ symbol: r.symbol, name: r.name, logo: r.logo, quantity: r.quantity, value: r.value, dayEur: (r.value * r.day) / (1 + r.day) || 0, dayPct: r.day, totEur: r.gain, totPct: r.cost ? r.value / r.cost - 1 : null }))}
            total={{ dayEur: s.day, dayPct, totEur: gain + s.realized, totPct: cost ? (gain + s.realized) / cost : null, realized: s.realized }} />
        </section>
      </div>

      <div className="dash3 two">
        <div className="panel">
          <div className="phd"><h2>Nos calls</h2><Link href="/calls">Tous les calls</Link></div>
          {!premium && calls.some((c) => c.status === "open") && <PremiumLock compact title="Nos calls en direct" text="Chaque call en cours, avec l'action, la thèse et le prix cible." />}
          <div className="list">
            {calls.map((c) => {
              if (!premium && c.status === "open") return null;
              const now = c.status === "closed" ? c.exitPrice ?? c.entryPrice : qOf[c.symbol]?.price ?? c.entryPrice;
              const perf = now / c.entryPrice - 1;
              return (
                <Link className="li" key={c.id} href="/calls">
                  <span className="withlogo"><Logo symbol={c.symbol} name={c.name} src={market.logo(c.symbol)} /><span><b>{c.name}</b><small>{c.title}</small></span></span>
                  <span />
                  <span className="r"><b className={tone(perf)}>{pct(perf)}</b><small>{c.status === "open" ? "en cours" : "clôturé"}</small></span>
                </Link>
              );
            })}
            {!calls.length && <p className="mute">Aucun call publié pour le moment.</p>}
          </div>
        </div>
        <div className="panel">
          <div className="phd"><h2>Top Pick de la semaine</h2>{premium && <Link href="/explorer">Découvrir</Link>}</div>
          {premium
            ? <Suspense fallback={<p className="mute">Sélection en cours…</p>}><DashPick /></Suspense>
            : <PremiumLock compact title="Notre Top Pick de la semaine" text="Chaque semaine, l'action que nous préférons, avec sa thèse et son objectif." />}
        </div>
      </div>
    </div>
  );
}

async function DashPick() {
  const t = await topPickOfWeek();
  if (!t) return <p className="mute">Le Top Pick de la semaine sera publié ici.</p>;
  const perf = t.entryPrice ? t.price / t.entryPrice - 1 : null;
  return (
    <Link className="toppick" href={`/actions/${encodeURIComponent(t.symbol)}`}>
      <span className="withlogo"><Logo symbol={t.symbol} name={t.name} src={t.logo} size={40} /><span><b>{t.name}</b><small>{t.symbol}</small></span></span>
      <p>{t.title}</p>
      <span className="tpk-f">
        <span><b>{money(t.price, t.currency)}</b>{perf != null && <em className={tone(perf)}> {pct(perf)} depuis le call</em>}</span>
        {t.targetPrice && <small>Objectif {money(t.targetPrice, t.currency)}</small>}
      </span>
    </Link>
  );
}
