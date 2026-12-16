import Link from "next/link";
import { screen, STRATEGY } from "@/lib/strategy";
import { compact, money, pct, tone } from "@/lib/format";
import { SearchBox } from "@/components/SearchBox";

export const metadata = { title: "Explorer" };
type P = { searchParams: Promise<{ min?: string; secteur?: string }> };

const LEVELS: [string, number][] = [["Toutes", 0], ["Score ≥ 50", 50], ["Score ≥ 70", 70]];

export default async function Explorer({ searchParams }: P) {
  const { min = "50", secteur } = await searchParams;
  const all = await screen().catch(() => []);
  const sectors = [...new Set(all.map((p) => p.sector))].sort();
  const list = all.filter((p) => p.score >= Number(min) && (!secteur || p.sector === secteur));
  const qs = (o: Record<string, string | undefined>) => "?" + new URLSearchParams(Object.entries({ min, secteur, ...o }).filter(([, v]) => v != null && v !== "") as [string, string][]).toString();

  return (
    <div className="wrap">
      <div className="pagehd">
        <div><h1>Explorer</h1><p className="mute">Les entreprises de notre univers classées selon la {STRATEGY.name}. Mis à jour chaque jour.</p></div>
        <SearchBox id="search-explorer" placeholder="Chercher une autre action" />
      </div>

      <div className="grid2" style={{ marginBottom: 16 }}>
        <div className="panel">
          <h2>Les critères chiffrés</h2>
          <div className="rules">{STRATEGY.criteria.map((c) => <div className="ok" key={c.key}><i>{c.points}</i><span>{c.label}</span></div>)}</div>
          <p className="note">Score sur 100, plafonné à 40 sans le critère de croissance. Le choix du marché mère et de la niche reste l&apos;affaire de l&apos;analyse : les sélections présentées personnellement sont dans les <Link href="/calls">calls</Link>.</p>
        </div>
        <div className="panel stackv" style={{ alignContent: "start" }}>
          <div><h3 style={{ marginBottom: 8 }}>Niveau</h3><div className="seg">{LEVELS.map(([l, v]) => <Link key={l} href={qs({ min: String(v) })} aria-current={Number(min) === v ? "page" : undefined}>{l}</Link>)}</div></div>
          <div><h3 style={{ marginBottom: 8 }}>Secteur</h3><div className="seg"><Link href={qs({ secteur: "" })} aria-current={!secteur ? "page" : undefined}>Tous</Link>{sectors.map((s) => <Link key={s} href={qs({ secteur: s })} aria-current={secteur === s ? "page" : undefined}>{s}</Link>)}</div></div>
          <p className="mute sm" style={{ margin: 0 }}>{list.length} entreprise{list.length > 1 ? "s" : ""} sur {all.length} analysées.</p>
        </div>
      </div>

      <div className="cards">
        {list.map((p) => (
          <Link key={p.symbol} href={`/actions/${encodeURIComponent(p.symbol)}`} className="panel" style={{ textDecoration: "none", display: "grid", gap: 14 }}>
            <div className="phd" style={{ margin: 0, alignItems: "start" }}>
              <div><h3>{p.name}</h3><span className="mute sm">{p.symbol} · {p.sector}</span></div>
              <span className={`score${p.score >= 70 ? " s-hi" : ""}`} title="Score de la méthode">{p.score}</span>
            </div>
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
        ))}
      </div>
      {!list.length && <p className="panel mute">Aucune entreprise ne passe ce filtre aujourd&apos;hui. Abaissez le niveau ou changez de secteur.</p>}
    </div>
  );
}
