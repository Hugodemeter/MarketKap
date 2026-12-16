import Link from "next/link";
import { Suspense } from "react";
import { and, desc, eq, inArray, isNotNull, like } from "drizzle-orm";
import { isPremium, requireMember } from "@/lib/billing";
import { topPickOfWeek } from "@/lib/toppick";
import { PremiumLock } from "@/components/PremiumLock";
import { getDb, schema } from "@/db";
import { portfolioStats } from "@/lib/stats";
import { allocationRules } from "@/lib/rules";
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
  const [s, calls, openCalls] = await Promise.all([
    portfolioStats(txs),
    db.select().from(schema.calls).where(like(schema.calls.symbol, "%.%")).orderBy(desc(schema.calls.createdAt)).limit(3),
    db.select().from(schema.calls).where(and(like(schema.calls.symbol, "%.%"), eq(schema.calls.status, "open"), isNotNull(schema.calls.targetPrice))).orderBy(desc(schema.calls.createdAt)).limit(20),
  ]);
  const callQuotes = await market.quotes([...new Set([...calls, ...openCalls].map((c) => c.symbol))]).catch(() => []);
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

      <div className="dc-three">
        <section className="panel">
          <div className="phd"><h2>Répartition</h2><span className="mute sm">par secteur</span></div>
          {rows.length ? (
            <div className="donut dc-donut">
              <Donut parts={s.sectors} label={compact(total, base)} sub="investis" />
              <div className="dleg">{s.sectors.slice(0, 4).map(([n, v], i) => <div key={n}><i style={{ background: PALETTE[i % PALETTE.length] }} /><span>{n}</span><b>{pct(v / total, 0, false)}</b></div>)}</div>
            </div>
          ) : <p className="mute">La répartition s&apos;affichera avec vos premières positions.</p>}
        </section>
        <section className="panel">
          <div className="phd"><h2>Vers l&apos;objectif</h2><span className="mute sm">prix cible des calls</span></div>
          {premium ? <Targets calls={openCalls} prices={Object.fromEntries(callQuotes.map((q) => [q.symbol, q.price]))} held={new Set(rows.map((r) => r.symbol))} />
            : <PremiumLock compact title="Nos calls en direct" text="Suis le chemin de chaque call en cours vers son prix cible." />}
        </section>
        <section className="panel dc-hold">
          <Holdings currency={base} limit={5}
            rows={rows.map((r) => ({ symbol: r.symbol, name: r.name, logo: r.logo, quantity: r.quantity, value: r.value, dayEur: (r.value * r.day) / (1 + r.day) || 0, dayPct: r.day, totEur: r.gain, totPct: r.cost ? r.value / r.cost - 1 : null }))}
            total={{ dayEur: s.day, dayPct, totEur: gain + s.realized, totPct: cost ? (gain + s.realized) / cost : null, realized: s.realized }} />
        </section>
      </div>

      <div className="dash3">
        <div className="panel">
          <div className="phd"><h2>Derniers calls</h2><Link href="/calls">Tous les calls</Link></div>
          <div className="list">
            {calls.map((c) => {
              if (!premium && c.status === "open") return (
                <Link className="li locked" key={c.id} href="/abonnement">
                  <span className="withlogo"><span className="lk-ic" aria-hidden="true">🔒</span><span><b>Call en cours</b><small>Publié le {c.createdAt.toLocaleDateString("fr-FR", { day: "numeric", month: "short" })} · réservé Premium</small></span></span>
                  <span />
                  <span className="r"><b>Débloquer</b><small>en direct</small></span>
                </Link>
              );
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
          <div className="phd"><h2>Règles de la méthode</h2></div>
          <div className="rules">{allocationRules(rows, total).map((r) => <div key={r.text} className={r.ok ? "ok" : "warn"}><i>{r.ok ? "✓" : "!"}</i><span>{r.text}</span></div>)}</div>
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

type CallRow = { id: string | number; symbol: string; name: string; entryPrice: number; targetPrice: number | null };

/** Progression des calls en cours vers leur prix cible (les lignes détenues d'abord). */
function Targets({ calls, prices, held }: { calls: CallRow[]; prices: Record<string, number>; held: Set<string> }) {
  const seen = new Set<string>();
  const list = [...calls].sort((a, b) => Number(held.has(b.symbol)) - Number(held.has(a.symbol)))
    .filter((c) => c.targetPrice && c.targetPrice !== c.entryPrice && !seen.has(c.symbol) && seen.add(c.symbol)).slice(0, 5);
  if (!list.length) return <p className="mute">Les calls en cours avec un prix cible s&apos;afficheront ici, avec leur chemin vers l&apos;objectif.</p>;
  return (
    <div className="prog">
      {list.map((c) => {
        const now = prices[c.symbol] ?? c.entryPrice;
        const p = Math.max(0, Math.min(1, (now - c.entryPrice) / (c.targetPrice! - c.entryPrice)));
        return (
          <Link key={c.id} href={`/actions/${encodeURIComponent(c.symbol)}`}>
            <p><b>{c.name}</b>{held.has(c.symbol) && <em>en portefeuille</em>}<span className="mute">{Math.round(p * 100)} %</span></p>
            <i style={{ ["--w" as string]: `${p * 100}%` }} />
          </Link>
        );
      })}
    </div>
  );
}
