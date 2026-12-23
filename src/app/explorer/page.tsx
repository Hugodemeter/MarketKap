import Link from "next/link";
import { isPremium, requireMember } from "@/lib/billing";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { market } from "@/lib/market";
import { money, pct, tone } from "@/lib/format";
import { DiscoverSearch } from "@/components/DiscoverSearch";
import { Logo } from "@/components/Logo";
import { DiscoverAlerts } from "@/components/DiscoverAlerts";
import { isAdvisor } from "@/lib/roles";
import { Trending } from "@/components/Trending";
import { countryOptions, indexQuotes, lightQuotes, sectorOptions, type LightQuote } from "@/lib/market/catalog";
import { usdPrices } from "@/lib/market/rates";
import { REGIONS } from "@/lib/market/labels";
import { POPULAR, THEMES } from "@/lib/discover";

function QCard({ q }: { q: LightQuote }) {
  return (
    <Link href={`/actions/${encodeURIComponent(q.symbol)}`} className="dx-pill">
      <span className="dx-lg"><Logo symbol={q.symbol} name={q.name} src={q.logo} size={34} /></span>
      <span className="dx-n"><b>{q.name}</b><small>{q.symbol.split(".")[0]}</small></span>
      <span className="dx-v">{money(q.price, q.currency)}<small className={tone(q.changePct)}>{pct(q.changePct, 2)}</small></span>
    </Link>
  );
}

export const metadata = { title: "Découvrir" };
type P = { searchParams: Promise<{ theme?: string; suivies?: string; univers?: string }> };


export default async function Explorer({ searchParams }: P) {
  const me = await requireMember();
  const premium = isPremium(me);
  const { theme, suivies, univers } = await searchParams;
  // Anciennes adresses : la liste complète et les thèmes ont maintenant leur page.
  if (univers || theme) redirect(`/explorer/entreprises${theme ? `?theme=${encodeURIComponent(theme)}` : ""}`);
  const symbols = [...new Set([...POPULAR, ...THEMES.flatMap((t) => t.symbols)])];
  const [idx, lq] = await Promise.all([
    indexQuotes().catch(() => []),
    lightQuotes(symbols).then(usdPrices).catch(() => [] as LightQuote[]),
  ]);
  const lOf = new Map(lq.map((q) => [q.symbol, q]));
  const followed = POPULAR.map((s) => lOf.get(s)).filter((q): q is LightQuote => !!q);
  const all = suivies === "tout";

  return (
    <div className="wrap disc dx">
      <header className="dx-hero">
        {idx.length > 0 && (
          <div className="dx-idx" aria-label="Indices">
            {idx.map((i) => <span key={i.name}>{i.name} <b>{i.currency ? money(i.price, i.currency).replace(/,\d+/, "") : i.price.toLocaleString("fr-FR", { maximumFractionDigits: 0 })}</b> <em className={tone(i.changePct)}>{pct(i.changePct, 2)}</em></span>)}
          </div>
        )}
        <h1>Découvre nos alertes, <em className="dx-g">avant tout le monde.</em></h1>
        <div className="dx-alerts"><Suspense fallback={<div className="dx-wait" aria-busy="true" />}><DiscoverAlerts premium={premium} advisor={isAdvisor(me)} /></Suspense></div>
      </header>

      <DiscoverSearch themes={THEMES.map((t) => ({ value: t.key, label: t.name }))} sectors={sectorOptions()} regions={REGIONS.map((r) => ({ value: `r-${r.key}`, label: r.name }))} countries={countryOptions()} />

      {lq.length > 0 && <Trending items={lq} />}

      {followed.length > 0 && (
        <section className="block" id="suivies">
          <div className="phd"><h2>Les plus suivies <em className="dx-g">en ce moment</em></h2><Link href={all ? "/explorer" : "/explorer?suivies=tout"} scroll={false}>{all ? "Réduire" : "Tout voir →"}</Link></div>
          <div className={`dx-grid${all ? " all" : ""}`}>{(all ? followed : followed.slice(0, 8)).map((q) => <QCard key={q.symbol} q={q} />)}</div>
        </section>
      )}

      <section className="block">
        <div className="phd"><h2>Investis dans <em className="dx-g">un thème</em></h2></div>
        <nav className="dx-themes" aria-label="Thèmes d'investissement">
          {THEMES.map((t) => (
            <Link key={t.key} href={`/explorer/entreprises?theme=${t.key}`}>
              {t.name}
              <span>{t.symbols.slice(0, 3).map((s) => <i key={s}><Logo symbol={s} src={market.logo(s)} size={24} /></i>)}</span>
            </Link>
          ))}
          <Link className="dk" href="/explorer/entreprises">Toutes les entreprises<em aria-hidden="true">→</em></Link>
        </nav>
      </section>
    </div>
  );
}
