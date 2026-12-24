import Link from "next/link";
import { Suspense } from "react";
import type { Transaction } from "@/db/schema";
import { money, pct, tone } from "@/lib/format";
import { shortName } from "@/lib/market/labels";
import { positionsFrom } from "@/lib/portfolio";
import type { portfolioStats } from "@/lib/stats";
import { AddStockDialog } from "./AddStockDialog";
import { LastAlert } from "./DiscoverAlerts";
import { Icon } from "./Icon";
import { Logo } from "./Logo";
import { MobilePositions, MobileTxs } from "./MobilePositions";
import { MobileTabs, PortfolioPicker } from "./MobileTabs";
import { NewPortfolioButton } from "./PortfolioControls";
import { BalanceCard } from "./PortfolioHero";
import { ResumeDialog } from "./ResumeDialog";

type Pf = { id: string; name: string };
const COLORS = ["#080B18", "#0E2EFF", "#7F92FF", "#C9CEDB", "#5B6178", "#E3E5EB"];

function Sectors({ sectors, total, count }: { sectors: [string, number][]; total: number; count: number }) {
  const parts = sectors.length > 6 ? [...sectors.slice(0, 5), ["Autres", sectors.slice(5).reduce((s, [, v]) => s + v, 0)] as [string, number]] : sectors;
  const C = 2 * Math.PI * 44;
  const starts = parts.map((_, i) => parts.slice(0, i).reduce((s, [, v]) => s + v, 0) / total);
  return (
    <div className="mh-don">
      <svg width="132" height="132" viewBox="0 0 110 110" aria-hidden="true">
        {parts.map(([n, v], i) => <circle key={n} cx="55" cy="55" r="44" fill="none" stroke={COLORS[i]} strokeWidth="13" strokeDasharray={`${Math.max(0, (v / total) * C - (parts.length > 1 ? 2 : 0))} ${C}`} strokeDashoffset={-starts[i] * C} transform="rotate(-90 55 55)" />)}
        <text x="55" y="56" textAnchor="middle" fontSize="17" fontWeight="500" fill="#080B18">{count}</text>
        <text x="55" y="69" textAnchor="middle" fontSize="10" fill="#5B6178">action{count > 1 ? "s" : ""}</text>
      </svg>
      <div>{parts.map(([n, v], i) => <p key={n}><i style={{ background: COLORS[i] }} /><span>{n}</span><b>{pct(v / total, 0, false)}</b></p>)}</div>
    </div>
  );
}

/**
 * Accueil sur téléphone (Hugo, 22/12) : Accueil et Portefeuille réunis en une page à trois onglets.
 * L'ordinateur garde ses deux pages. `news` est rendu par la page, qui l'utilise aussi sur ordinateur.
 */
export function MobileHome({ portfolios, total: all, current, txs, stats: s, premium, news }: { portfolios: (Pf & { value: string })[]; total: string; current?: Pf; txs: Transaction[]; stats: Awaited<ReturnType<typeof portfolioStats>>; premium: boolean; news: React.ReactNode }) {
  const { base, total, cost } = s;
  const rows = s.rows.map((r) => ({ ...r, name: shortName(r.name) }));
  if (!portfolios.length) return (
    <div className="mh only-m">
      <h1 className="mh-h1">Crée ton portefeuille</h1>
      <p className="mh-empty">Ajoute tes actions et suis leur valeur chaque jour.</p>
      <div className="mh-new"><NewPortfolioButton /></div>
      <div className="mh-h"><h2>Nos alertes</h2><Link href="/stock-picks">Tout voir</Link></div>
      <Suspense fallback={<p className="mute">Chargement…</p>}><LastAlert premium={premium} /></Suspense>
    </div>
  );

  const names = new Map(rows.map((r) => [r.symbol, r.name]));
  const books = portfolios.map((p) => ({ ...p, pos: positionsFrom(txs.filter((t) => t.portfolioId === p.id)) }));
  const weight = (v: number) => (total ? v / total : 0);
  const mrows = rows.map((r) => ({
    symbol: r.symbol, name: r.name, logo: r.logo, price: r.price, currency: r.currency, rate: r.rate, value: r.value, gain: r.gain, gainPct: r.cost ? r.value / r.cost - 1 : null, weight: weight(r.value),
    holders: books.flatMap((b) => { const p = b.pos.find((x) => x.symbol === r.symbol); return p && p.quantity > 0 ? [{ id: b.id, name: b.name, quantity: p.quantity, avgCost: p.avgCost }] : []; }),
  }));
  const moving = rows.filter((r) => tone(r.day)).sort((a, b) => Math.abs(b.day) - Math.abs(a.day)).slice(0, 3);
  const gain = total - cost;
  const sum = (
    <div className="mh-sm"><b>{money(total, base, 0)}</b>{rows.length > 0 && <span className={tone(cost ? total / cost - 1 : 0)}>{gain >= 0 ? "+" : "−"}{money(Math.abs(gain), base, 0)} ({pct(cost ? total / cost - 1 : null)})</span>}</div>
  );
  // Le portefeuille affiché en premier dans la liste d'ajout.
  const addTo = current ? [current, ...portfolios.filter((p) => p.id !== current.id)] : portfolios;

  return (
    <div className="mh only-m">
      <div className="mh-top">
        <PortfolioPicker portfolios={portfolios} total={all} current={current} />
        <AddStockDialog portfolios={addTo} className="mh-add"><Icon name="plus" size={21} /><span className="dx-sr">Ajouter une action</span></AddStockDialog>
      </div>
      <MobileTabs
        today={<>
          <BalanceCard curves={s.curves} perfs={s.perfs} total={total} currency={base} dayEur={s.day} />
          {moving.length > 0 && <>
            <div className="mh-h"><h2>Ça bouge aujourd&apos;hui</h2><ResumeDialog base={base} rows={rows.map((r) => ({ symbol: r.symbol, name: r.name, logo: r.logo, price: r.price * r.rate, currency: base, weight: weight(r.value), dayPct: r.day, dayEur: (r.value * r.day) / (1 + r.day) || 0, totPct: null, totEur: r.gain }))} /></div>
            <div className="mh-list">
              {moving.map((r) => (
                <Link className="mh-ps" key={r.symbol} href={`/actions/${encodeURIComponent(r.symbol)}`}>
                  <Logo symbol={r.symbol} name={r.name} src={r.logo} size={38} />
                  <span className="mh-n"><b>{r.name}</b><small>{r.symbol.split(".")[0]}</small></span>
                  <span className="mh-v"><b className={tone(r.day)}>{pct(r.day)}</b><small>aujourd&apos;hui</small></span>
                </Link>
              ))}
            </div>
          </>}
          <div className="mh-h"><h2>Nos alertes</h2><Link href="/stock-picks">Tout voir</Link></div>
          <Suspense fallback={<p className="mute">Chargement…</p>}><LastAlert premium={premium} /></Suspense>
          {rows.length > 0 && <><div className="mh-h"><h2>Actualités de mes actions</h2></div>{news}</>}
        </>}
        positions={<>{sum}<MobilePositions rows={mrows} base={base} where={!current && portfolios.length > 1} /></>}
        analysis={<>
          {sum}
          <div className="mh-h"><h2>Répartition</h2></div>
          {rows.length && total ? <Sectors sectors={s.sectors} total={total} count={rows.length} /> : <p className="mh-empty">La répartition s&apos;affichera avec ta première action.</p>}
          <div className="mh-two">
            <div><small>Dividendes par an</small><b>{money(s.divs, base, 0)}</b></div>
            <div><small>Rendement</small><b>{total ? pct(s.divs / total, 1, false) : "—"}</b></div>
          </div>
          <MobileTxs txs={[...txs].sort((a, b) => b.tradeDate.localeCompare(a.tradeDate) || +b.createdAt - +a.createdAt).map((t) => ({ id: t.id, pf: t.portfolioId, type: t.type, symbol: t.symbol, name: names.get(t.symbol) ?? t.symbol.split(".")[0], date: t.tradeDate, quantity: t.quantity, price: t.price, currency: t.currency, eur: money(t.price * (s.fx[t.currency] ?? NaN), base) }))} />
        </>}
      />
    </div>
  );
}
