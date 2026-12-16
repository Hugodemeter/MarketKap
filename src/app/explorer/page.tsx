import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { evaluate, screen, STRATEGY, type Pick } from "@/lib/strategy";
import { market } from "@/lib/market";
import { getDb, schema } from "@/db";
import { compact, money, pct, tone } from "@/lib/format";
import { SearchBox } from "@/components/SearchBox";
import { Logo } from "@/components/Logo";

export const metadata = { title: "Explorer" };
type P = { searchParams: Promise<{ secteur?: string; tout?: string }> };

const WEEK = 7 * 86400e3;

function PickCard({ p, badge }: { p: Pick; badge?: React.ReactNode }) {
  return (
    <Link href={`/actions/${encodeURIComponent(p.symbol)}`} className="panel pick">
      <div className="phd" style={{ margin: 0, alignItems: "center" }}>
        <span className="withlogo"><Logo symbol={p.symbol} name={p.name} src={p.logo} size={42} /><span><h3>{p.name}</h3><span className="mute sm">{p.symbol} · {p.sector}</span></span></span>
        <span className={`score${p.score >= 70 ? " s-hi" : ""}`} title="Score de la méthode, sur 100">{p.score}</span>
      </div>
      {badge}
      <div className="ratios" style={{ gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 8 }}>
        {[["Croissance CA (3 ans)", pct(p.metrics.growth, 0)], ["Marge op. vs 3 ans", p.metrics.marginDelta == null ? "—" : `${p.metrics.marginDelta >= 0 ? "+" : ""}${(p.metrics.marginDelta * 100).toFixed(1).replace(".", ",")} pts`], ["Croissance FCF", pct(p.metrics.fcfGrowth, 0)], ["Dilution / an", pct(p.metrics.dilution, 1)]].map(([a, b]) => (
          <div key={a} style={{ background: "var(--panel2)" }}><span className="mute sm">{a}</span><b style={{ fontSize: 17 }}>{b}</b></div>
        ))}
      </div>
      <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
        <span><b>{money(p.price, p.currency)}</b> <span className={`sm ${tone(p.changePct)}`}>{pct(p.changePct, 2)}</span></span>
        <span className="mute sm">{compact(p.marketCap, p.currency)} · {pct(p.metrics.fromHigh, 0)} du plus haut</span>
      </div>
    </Link>
  );
}

export default async function Explorer({ searchParams }: P) {
  const { secteur, tout } = await searchParams;
  const db = await getDb();
  const [all, calls] = await Promise.all([
    screen().catch(() => [] as Pick[]),
    db.select().from(schema.calls).where(eq(schema.calls.status, "open")).orderBy(desc(schema.calls.createdAt)),
  ]);

  // Nos sélections : les calls de la semaine ; à défaut, les derniers calls en cours.
  const now = Date.now();
  const recent = calls.filter((c) => now - c.createdAt.getTime() < WEEK);
  const chosen = (recent.length ? recent : calls).slice(0, 6);
  const extraSyms = chosen.map((c) => c.symbol).filter((s) => !all.some((p) => p.symbol === s));
  const extra = extraSyms.length ? await Promise.all(extraSyms.map(async (s) => {
    const [[q], pr, f] = await Promise.all([market.quotes([s]).catch(() => []), market.profile(s).catch(() => null), market.financials(s).catch(() => [])]);
    return q ? evaluate(q, pr, f) : null;
  })) : [];
  const bySym = new Map([...all, ...extra.filter((x): x is Pick => !!x)].map((p) => [p.symbol, p]));
  const selections = chosen.map((c) => ({ c, p: bySym.get(c.symbol) })).filter((x): x is { c: typeof x.c; p: Pick } => !!x.p);
  const selected = new Set(selections.map((s) => s.p.symbol));

  const rest = all.filter((p) => !selected.has(p.symbol));
  const sectors = [...new Set(rest.map((p) => p.sector))].sort();
  const inSector = rest.filter((p) => !secteur || p.sector === secteur);
  const interesting = inSector.filter((p) => p.score >= 50);
  const others = inSector.filter((p) => p.score < 50);
  const qs = (o: Record<string, string | undefined>) => "?" + new URLSearchParams(Object.entries({ secteur, tout, ...o }).filter(([, v]) => v != null && v !== "") as [string, string][]).toString();

  return (
    <div className="wrap">
      <div className="pagehd">
        <div><h1>Explorer</h1><p className="mute">Nos sélections de la semaine, puis toutes les entreprises intéressantes selon la {STRATEGY.name}.</p></div>
        <SearchBox id="search-explorer" placeholder="Chercher n'importe quelle action" />
      </div>

      <section className="block">
        <div className="phd"><h2>Nos sélections de la semaine</h2><Link href="/calls">Tous nos calls</Link></div>
        {selections.length ? (
          <div className="cards">
            {selections.map(({ c, p }) => (
              <PickCard key={c.id} p={p} badge={
                <div className="sel">
                  <span className="tag acc">{now - c.createdAt.getTime() < WEEK ? "Nouveau cette semaine" : "Call en cours"}</span>
                  <p>{c.title}</p>
                  {c.targetPrice && <span className="mute sm">Objectif {money(c.targetPrice, c.currency)} · entrée {money(c.entryPrice, c.currency)}</span>}
                </div>
              } />
            ))}
          </div>
        ) : <p className="panel mute">Pas encore de sélection publiée cette semaine. Elles apparaîtront ici dès le prochain call.</p>}
      </section>

      <section className="block">
        <div className="phd"><h2>Les autres actions intéressantes</h2><span className="mute sm">{interesting.length} entreprise{interesting.length > 1 ? "s" : ""} sur {all.length} analysées</span></div>
        <nav className="seg" aria-label="Secteur" style={{ marginBottom: 20 }}>
          <Link href={qs({ secteur: "" })} aria-current={!secteur ? "page" : undefined}>Tous les secteurs</Link>
          {sectors.map((s) => <Link key={s} href={qs({ secteur: s })} aria-current={secteur === s ? "page" : undefined}>{s}</Link>)}
        </nav>
        {interesting.length ? <div className="cards">{interesting.map((p) => <PickCard key={p.symbol} p={p} />)}</div>
          : <p className="panel mute">Aucune entreprise de ce secteur ne ressort de la méthode aujourd&apos;hui.</p>}
      </section>

      {others.length > 0 && (
        <section className="block">
          <div className="phd"><h2>Le reste de l&apos;univers</h2>{tout ? <Link href={qs({ tout: "" })}>Masquer</Link> : <Link href={qs({ tout: "1" })}>Afficher les {others.length} autres</Link>}</div>
          {tout ? <div className="cards">{others.map((p) => <PickCard key={p.symbol} p={p} />)}</div>
            : <p className="mute">Ces entreprises ne remplissent pas encore assez de critères (croissance, marges, cash-flow, dilution, taille).</p>}
        </section>
      )}
    </div>
  );
}
