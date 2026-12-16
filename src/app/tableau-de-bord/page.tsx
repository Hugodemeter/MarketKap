import Link from "next/link";
import { Suspense } from "react";
import { desc, eq, inArray, like } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { portfolioStats } from "@/lib/stats";
import { allocationRules } from "@/lib/rules";
import { screen } from "@/lib/strategy";
import { market } from "@/lib/market";
import { compact, money, num, pct, tone } from "@/lib/format";
import { PortfolioHero } from "@/components/PortfolioHero";
import { Donut, PALETTE } from "@/components/Viz";
import { AddStockDialog } from "@/components/AddStockDialog";
import { Logo } from "@/components/Logo";
import { Icon } from "@/components/Icon";

export const metadata = { title: "Tableau de bord" };

export default async function Dashboard() {
  const user = await requireUser();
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
      <PortfolioHero points={s.holdings} total={total} currency={base} day={s.day} dayPct={dayPct}
        actions={<>
          {pfs.length ? <AddStockDialog portfolios={pfs} className="tile acc"><Icon name="plus" /><span>Ajouter</span></AddStockDialog> : <Link className="tile acc" href="/portefeuilles"><Icon name="plus" /><span>Portefeuille</span></Link>}
          <Link className="tile" href="/explorer"><Icon name="search" /><span>Rechercher</span></Link>
          <Link className="tile" href="/explorer"><Icon name="compass" /><span>Découvrir</span></Link>
          <Link className="tile" href="/calls"><Icon name="megaphone" /><span>Nos calls</span></Link>
        </>} />

      <section className="hold" aria-label="Mes actions">
        <div className="hold-hd"><h2>Mes actions</h2>{pfs[0] && <Link href={`/portefeuilles/${pfs[0].id}`}>Gérer</Link>}</div>
        {rows.length ? (
          <>
            <ul>
              {rows.map((r) => (
                <li key={r.symbol}>
                  <Link href={`/actions/${encodeURIComponent(r.symbol)}`}>
                    <Logo symbol={r.symbol} name={r.name} src={r.logo} />
                    <span className="h-n"><b>{r.name}</b><small>{num(r.quantity, r.quantity % 1 ? 2 : 0)} action{r.quantity > 1 ? "s" : ""} · {money(r.price, r.currency)}</small></span>
                    <span className="h-v"><b>{money(r.value, base)}</b><small className={tone(r.gain)}>{r.gain >= 0 ? "+" : "−"}{money(Math.abs(r.gain), base)} ({pct(r.cost ? r.value / r.cost - 1 : null)})</small></span>
                  </Link>
                </li>
              ))}
            </ul>
            <div className="hold-tot">
              <span>P&amp;L total{s.realized ? <small> dont {money(s.realized, base)} réalisés</small> : null}</span>
              <b className={tone(gain + s.realized)}>{gain + s.realized >= 0 ? "+" : "−"}{money(Math.abs(gain + s.realized), base)} <small>({pct(cost ? (gain + s.realized) / cost : null)})</small></b>
            </div>
          </>
        ) : <p className="mute">Aucune action pour l&apos;instant. Ajoutez votre premier achat avec le bouton ci-dessus.</p>}
      </section>

      <div className="dash3">
        <div className="panel">
          <div className="phd"><h2>Derniers calls</h2><Link href="/calls">Tous les calls</Link></div>
          <div className="list">
            {calls.map((c) => {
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
          <div className="phd"><h2>Répartition par secteur</h2></div>
          {rows.length ? (
            <div className="donut">
              <Donut parts={s.sectors} label={compact(total, base)} sub="investis" />
              <div className="dleg">{s.sectors.map(([n, v], i) => <div key={n}><i style={{ background: PALETTE[i % PALETTE.length] }} /><span>{n}</span><b>{pct(v / total, 0, false)}</b></div>)}</div>
            </div>
          ) : <p className="mute">La répartition s&apos;affichera avec vos premières positions.</p>}
          <h3 style={{ margin: "22px 0 12px" }}>Règles de la méthode</h3>
          <div className="rules">{allocationRules(rows, total).map((r) => <div key={r.text} className={r.ok ? "ok" : "warn"}><i>{r.ok ? "✓" : "!"}</i><span>{r.text}</span></div>)}</div>
        </div>
        <div className="panel">
          <div className="phd"><h2>Pépites du moment</h2><Link href="/explorer">Explorer</Link></div>
          <Suspense fallback={<p className="mute">Analyse des comptes en cours…</p>}><DashPicks /></Suspense>
        </div>
      </div>
    </div>
  );
}

async function DashPicks() {
  const picks = (await screen().catch(() => [])).filter((p) => (p.metrics.growth ?? 0) > 0.15).slice(0, 6);
  return (
    <div className="list">
      {picks.map((p) => (
        <Link className="li" key={p.symbol} href={`/actions/${encodeURIComponent(p.symbol)}`}>
          <span className="withlogo"><Logo symbol={p.symbol} name={p.name} src={p.logo} /><span><b>{p.name}</b><small>{p.sector} · CA {pct(p.metrics.growth, 0)}/an</small></span></span>
          <span />
          <span className="r"><b>{money(p.price, p.currency)}</b><small className={tone(p.changePct)}>{pct(p.changePct, 2)}</small></span>
        </Link>
      ))}
      {!picks.length && <p className="mute">Aucune entreprise ne passe le filtre de croissance aujourd&apos;hui.</p>}
    </div>
  );
}
