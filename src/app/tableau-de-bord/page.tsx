import Link from "next/link";
import { desc, eq, inArray } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { portfolioStats } from "@/lib/stats";
import { allocationRules } from "@/lib/rules";
import { screen } from "@/lib/strategy";
import { market } from "@/lib/market";
import { compact, money, pct, tone } from "@/lib/format";
import { ValueChart } from "@/components/ValueChart";
import { Donut, Kpi, MiniBars, PALETTE, Spark } from "@/components/Viz";
import { AddStockDialog } from "@/components/AddStockDialog";
import { Logo } from "@/components/Logo";

export const metadata = { title: "Tableau de bord" };

export default async function Dashboard() {
  const user = await requireUser();
  const db = await getDb();
  const pfs = await db.select({ id: schema.portfolios.id, name: schema.portfolios.name }).from(schema.portfolios).where(eq(schema.portfolios.userId, user.id));
  const txs = pfs.length ? await db.select().from(schema.transactions).where(inArray(schema.transactions.portfolioId, pfs.map((p) => p.id))) : [];
  const [s, picks, calls] = await Promise.all([
    portfolioStats(txs),
    screen().catch(() => []),
    db.select().from(schema.calls).orderBy(desc(schema.calls.createdAt)).limit(3),
  ]);
  const callQuotes = await market.quotes([...new Set(calls.map((c) => c.symbol))]).catch(() => []);
  const qOf = Object.fromEntries(callQuotes.map((q) => [q.symbol, q]));
  const { base, rows, total, cost } = s;
  const monthly = s.series.filter((_, i) => i % 21 === 0 || i === s.series.length - 1).slice(-8).map((p) => p.value);
  const first = user.name.split(" ")[0];

  return (
    <div className="wrap">
      <div className="pagehd">
        <div><h1>Bonjour {first}</h1><p className="mute">Votre patrimoine investi, les calls et les pépites du moment.</p></div>
        {pfs.length ? <AddStockDialog portfolios={pfs} /> : <Link className="btn acc" href="/portefeuilles">+ Créer un portefeuille</Link>}
      </div>

      <div className="kpi4">
        <Kpi hi icon="wallet" title="Valeur totale" value={money(total, base, 0)} sub={s.month != null ? <><b className={tone(s.month)}>{pct(s.month)}</b> sur un mois</> : "Tous portefeuilles"} viz={<MiniBars values={monthly} hi />} />
        <Kpi icon="chart" title="Plus-value latente" value={money(total - cost, base, 0)} sub={<><b className={tone(total - cost)}>{cost ? pct(total / cost - 1) : "—"}</b> sur le capital investi</>} />
        <Kpi icon="up" title="Aujourd'hui" value={money(s.day, base, 0)} sub={<><b className={tone(s.day)}>{total ? pct(s.day / (total - s.day), 2) : "—"}</b> sur la journée</>} />
        <Kpi icon="coins" title="Dividendes / an" value={money(s.divs, base, 0)} sub={<>rendement {total ? pct(s.divs / total, 2, false) : "—"} (estimation)</>} />
      </div>

      <div className="dash">
        <div className="panel">
          <div className="phd"><h2>Évolution sur un an</h2><span className="pill">{rows.length} ligne{rows.length > 1 ? "s" : ""}</span></div>
          <ValueChart points={s.series} currency={base} />
        </div>
        <div className="panel">
          <div className="phd"><h2>Répartition par secteur</h2></div>
          {rows.length ? (
            <div className="donut">
              <Donut parts={s.sectors} label={compact(total, base)} sub="investis" />
              <div className="dleg">{s.sectors.map(([n, v], i) => <div key={n}><i style={{ background: PALETTE[i % PALETTE.length] }} /><span>{n}</span><b>{pct(v / total, 0, false)}</b></div>)}</div>
            </div>
          ) : <p className="mute">La répartition s&apos;affichera avec vos premières positions.</p>}
          <h3 style={{ margin: "20px 0 10px" }}>Règles de la méthode</h3>
          <div className="rules">{allocationRules(rows, total).map((r) => <div key={r.text} className={r.ok ? "ok" : "warn"}><i>{r.ok ? "✓" : "!"}</i><span>{r.text}</span></div>)}</div>
        </div>
      </div>

      <div className="dash3">
        <div className="panel">
          <div className="phd"><h2>Mes positions</h2>{pfs[0] && <Link href={`/portefeuilles/${pfs[0].id}`}>Gérer</Link>}</div>
          <div className="list">
            {rows.slice(0, 6).map((r) => (
              <Link className="li" key={r.symbol} href={`/actions/${encodeURIComponent(r.symbol)}`}>
                <span className="withlogo"><Logo symbol={r.symbol} name={r.name} src={r.logo} /><span><b>{r.symbol}</b><small>{r.name}</small></span></span>
                <Spark values={r.spark} color={r.gainPct >= 0 ? "var(--up)" : "var(--dn)"} />
                <span className="r"><b>{money(r.value, base, 0)}</b><small className={tone(r.gainPct)}>{pct(r.gainPct)}</small></span>
              </Link>
            ))}
            {!rows.length && <p className="mute">Aucune position. Ajoutez votre premier achat.</p>}
          </div>
        </div>
        <div className="panel">
          <div className="phd"><h2>Pépites du moment</h2><Link href="/explorer">Explorer</Link></div>
          <div className="list">
            {picks.filter((p) => (p.metrics.growth ?? 0) > 0.15).slice(0, 5).map((p) => (
              <Link className="li" key={p.symbol} href={`/actions/${encodeURIComponent(p.symbol)}`}>
                <span className="withlogo"><Logo symbol={p.symbol} name={p.name} src={p.logo} /><span><b>{p.name}</b><small>{p.sector} · CA {pct(p.metrics.growth, 0)}/an</small></span></span>
                <span />
                <span className="r"><span className={`score${p.score >= 70 ? " s-hi" : ""}`}>{p.score}</span></span>
              </Link>
            ))}
            {!picks.some((p) => (p.metrics.growth ?? 0) > 0.15) && <p className="mute">Aucune entreprise ne passe le filtre de croissance aujourd&apos;hui.</p>}
          </div>
        </div>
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
      </div>
    </div>
  );
}
