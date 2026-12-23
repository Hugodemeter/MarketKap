"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Tile, TileGroup, TileKind } from "@/lib/market/tiles";
import { compact, money, num, pct } from "@/lib/format";
import { openModal } from "@/lib/modal";
import { useSize } from "./chartTools";

type Item = { title: string; note?: string; tile?: Tile };
type Range = 5 | 10 | 0;
/** L'essentiel, montré d'office avec le cours : 12 cases. Les suivantes comblent une donnée absente (PEG, dividende…). */
const MAIN = ["Revenue", "EBITDA", "Net Income", "Free Cash Flow", "EPS", "Cash & Debt", "Dividends", "Operating Margin", "PE Ratio", "Forward PE", "PEG Ratio",
  "ROIC", "FCF Yield", "Gross Margin", "Profit Margin", "Shares Outstanding", "EV / EBITDA"];

const fmtV = (k: TileKind, v: number | null | undefined, cur: string) =>
  v == null ? "—" : k === "pct" ? pct(v, 1, false) : k === "ps" ? money(v, cur) : k === "x" ? num(v, Math.abs(v) < 10 ? 2 : 1) : k === "shares" ? compact(v) : compact(v, cur);
const short = (s: string) => s.replace(/,0+(?=\D|$)/, "").replace(/(,\d*?)0+(?=\D|$)/, "$1");
const fmtTick = (k: TileKind, v: number) => (v === 0 ? "0" : short(k === "pct" ? `${num(v * 100, 1)} %` : k === "x" || k === "ps" ? num(v, 2) : compact(v)));

/** Graduations « rondes » (1, 2, 2,5, 5 × 10^n) couvrant [lo, hi]. */
function ticks(lo: number, hi: number, n: number, tight = false) {
  if (hi === lo) hi = lo + 1;
  const raw = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw * 0.999) ?? raw;
  const a = Math.floor(lo / step), b = Math.ceil(hi / step), out: number[] = [];
  for (let t = a; t <= b; t++) if (!tight || (t * step >= lo && t * step <= hi)) out.push(t * step);
  return out;
}
const day = (t: string, o: Intl.DateTimeFormatOptions) => new Date(t + "T12:00:00").toLocaleDateString("fr-FR", o);

/** Doigt ou souris qui glisse : l'indice suivi ; un défilement de la page l'annule (touch-action: pan-y). */
function useTrack(at: (x: number) => number) {
  const [hov, setHov] = useState<number | null>(null);
  const move = (e: React.PointerEvent) => setHov(at(e.clientX - e.currentTarget.getBoundingClientRect().left));
  return [hov, { onPointerDown: move, onPointerMove: move, onPointerLeave: () => setHov(null), onPointerCancel: () => setHov(null) }] as const;
}

function Tip({ x, W, title, children }: { x: number; W: number; title: string; children: React.ReactNode }) {
  return <div className="fg-tip" style={x > W / 2 ? { right: W - x + 10 } : { left: x + 10 }}><span className="fg-tl">{title}</span>{children}</div>;
}

/** Barres d'un indicateur, dessinées en pixels écran : les textes gardent leur taille du téléphone à l'ordinateur. */
function Bars({ t, labels, big }: { t: Tile; labels: string[]; big?: boolean }) {
  const [box, { w: W, h: H }] = useSize<HTMLDivElement>();
  const n = labels.length, vals = t.series.flatMap((s) => s.values.filter((v): v is number => v != null));
  const tk = ticks(Math.min(0, ...vals), Math.max(0, t.mark ?? 0, ...vals), big ? 5 : 4), lo = tk[0], hi = tk[tk.length - 1];
  const names = tk.map((v) => fmtTick(t.kind, v)), L = Math.max(...names.map((s) => s.length)) * (big ? 7 : 6.2) + 10, T = 10, B = 24;
  const slot = Math.max((W - L) / Math.max(n, 1), 1), X = (i: number) => L + slot * (i + 0.5);
  const Y = (v: number) => T + ((hi - v) / (hi - lo || 1)) * (H - T - B);
  const k = t.series.length, bw = Math.max(1.5, Math.min((slot * 0.68) / k, big ? 44 : 22) * (n < 3 ? 1.6 : 1));
  const wide = Math.max(...labels.map((l) => l.length)) * (big ? 7.2 : 6.6) + 18, every = Math.max(1, Math.ceil(wide / slot));
  const [hov, on] = useTrack((x) => Math.max(0, Math.min(n - 1, Math.floor((x - L) / slot))));
  return (
    <div className="fg-chart" ref={box} {...on}>
      {W > 0 && <svg width={W} height={H} role="img" aria-label={t.title}>
        {tk.map((v, i) => <g key={v}><line x1={L} x2={W} y1={Y(v)} y2={Y(v)} className={v === 0 ? "zero" : "grid"} /><text x={L - 8} y={Y(v) + 4} textAnchor="end" className="tick">{names[i]}</text></g>)}
        {t.mark != null && <line x1={L} x2={W} y1={Y(t.mark)} y2={Y(t.mark)} className="mark" />}
        {labels.map((l, i) => (
          <g key={i} className={hov != null && hov !== i ? "dim" : undefined}>
            {t.series.map((s, j) => {
              const v = s.values[i];
              if (v == null) return null;
              const y = Math.min(Y(v), Y(0)), h = Math.max(Math.abs(Y(v) - Y(0)), v ? 1 : 0);
              return <rect key={s.name} x={X(i) - (bw * k) / 2 + j * bw} width={Math.max(bw - (k > 1 ? 1 : 0), 1)} y={y} height={h} rx={Math.min(3, bw / 4, h / 2)} fill={s.color} />;
            })}
            {(n - 1 - i) % every === 0 && X(i) - wide / 2 > L - 14 && <text x={Math.min(X(i), W - wide / 2 + 9)} y={H - 6} textAnchor="middle" className="tick">{l}</text>}
          </g>
        ))}
      </svg>}
      {hov != null && <Tip x={X(hov)} W={W} title={labels[hov]}>{t.series.map((s) => <span key={s.name} className="fg-tr"><i style={{ background: s.color }} />{s.name}<b>{fmtV(t.kind, s.values[hov], t.currency)}</b></span>)}</Tip>}
    </div>
  );
}

/** Cours de bourse : courbe noire à trait fin. */
function Price({ data, currency, big }: { data: [string, number][]; currency: string; big?: boolean }) {
  const [box, { w: W, h: H }] = useSize<HTMLDivElement>();
  const every = Math.max(1, Math.ceil(data.length / Math.max(W, 200))), pts = data.filter((_, i) => (data.length - 1 - i) % every === 0);
  const v = pts.map((p) => p[1]), min = Math.min(...v), max = Math.max(...v), pad = (max - min) * 0.06 || 1, lo = Math.max(0, min - pad), hi = max + pad;
  const tk = ticks(lo, hi, big ? 5 : 4, true), names = tk.map((x) => short(num(x, max < 20 ? 2 : 0))), L = Math.max(...names.map((s) => s.length), 1) * (big ? 7 : 6.2) + 10, T = 10, B = 24, n = pts.length;
  // Abscisse selon la date : les cours sont plus espacés avant la dernière année.
  const ms = pts.map((p) => Date.parse(p[0])), span = Math.max(ms[n - 1] - ms[0], 1);
  const X = (i: number) => L + ((ms[i] - ms[0]) / span) * (W - L - 2), Y = (x: number) => T + ((hi - x) / (hi - lo)) * (H - T - B);
  const [hov, on] = useTrack((x) => { const t = ms[0] + ((x - L) / (W - L - 2)) * span; let b = 0; for (let i = 1; i < n; i++) if (Math.abs(ms[i] - t) < Math.abs(ms[b] - t)) b = i; return b; });
  const path = pts.map((p, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(p[1]).toFixed(1)}`).join("");
  // Une étiquette au premier cours de chaque année, espacées d'au moins 44 px.
  let last = -99;
  const years = pts.flatMap((p, i) => { if (!i || p[0].slice(0, 4) === pts[i - 1][0].slice(0, 4) || X(i) - last < 44 || X(i) > W - 18) return []; last = X(i); return [[i, p[0].slice(0, 4)] as const]; });
  return (
    <div className="fg-chart" ref={box} {...on}>
      {W > 0 && <svg width={W} height={H} role="img" aria-label="Cours de bourse">
        {tk.map((x, i) => <g key={x}><line x1={L} x2={W} y1={Y(x)} y2={Y(x)} className="grid" /><text x={L - 8} y={Y(x) + 4} textAnchor="end" className="tick">{names[i]}</text></g>)}
        <path d={`${path}L${X(n - 1)},${H - B}L${L},${H - B}Z`} fill="#080B18" fillOpacity=".07" />
        <path d={path} fill="none" stroke="#080B18" strokeWidth="1.5" strokeLinejoin="round" />
        {years.map(([i, y]) => <text key={y} x={X(i)} y={H - 6} textAnchor="middle" className="tick">{y}</text>)}
        {hov != null && <g><line x1={X(hov)} x2={X(hov)} y1={T} y2={H - B} className="zero" /><circle cx={X(hov)} cy={Y(pts[hov][1])} r="4" fill="#080B18" stroke="#fff" strokeWidth="2" /></g>}
      </svg>}
      {hov != null && <Tip x={X(hov)} W={W} title={day(pts[hov][0], { day: "numeric", month: "short", year: "numeric" })}><span className="fg-tr"><i style={{ background: "#080B18" }} />Cours<b>{money(pts[hov][1], currency)}</b></span></Tip>}
    </div>
  );
}

/** Finances en petits graphiques : une case par chiffre ou par ratio, chacune agrandissable avec ses montants. */
export function FinGrid({ groups, labels, prices, currency, step, full }: {
  groups: TileGroup[]; labels: string[]; prices: [string, number][]; currency: string;
  /** Périodes par an (1 en annuel, 4 en trimestriel). */ step: number; /** false = compte gratuit (5 ans seulement). */ full: boolean;
}) {
  const [range, setRange] = useState<Range>(full && step === 1 ? 10 : 5);
  const [more, setMore] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const dlg = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dlg.current;
    if (!d) return;
    if (open != null && !d.open) openModal(d);
    if (open == null && d.open) d.close();
  }, [open]);

  const ttm = labels.at(-1) === "TTM" ? 1 : 0, keep = range ? Math.min(labels.length, range * step + ttm) : labels.length;
  const cut = (t: Tile): Tile => (t.labels ? t : { ...t, series: t.series.map((s) => ({ ...s, values: s.values.slice(-keep) })) });
  const L = labels.slice(-keep);
  const end = prices.at(-1)?.[0] ?? "", start = range ? `${Number(end.slice(0, 4)) - range}${end.slice(4)}` : "";
  const P = prices.filter((p) => p[0] >= start), perf = P.length > 1 ? P[P.length - 1][1] / P[0][1] - 1 : null;

  const every: { title: string; items: Item[] }[] = groups.map((g) => ({ title: g.title, items: g.tiles.map((t) => ({ title: t.title, note: t.note, tile: cut(t) })).filter((t) => t.tile.series.some((s) => s.values.some((v) => v))) })).filter((g) => g.items.length);
  const flat = every.flatMap((g) => g.items), price: Item[] = P.length > 1 ? [{ title: "Price" }] : [];
  const top = [...price, ...MAIN.flatMap((t) => flat.filter((x) => x.title === t))].slice(0, 12);
  const rest = every.map((g) => ({ ...g, items: g.items.filter((x) => !top.includes(x)) })).filter((g) => g.items.length), extra = rest.reduce((a, g) => a + g.items.length, 0);
  const sections = [{ title: "", items: top }, ...(more ? rest : [])];
  const all = sections.flatMap((s) => s.items), go = (d: number) => setOpen((o) => (o == null ? o : (o + d + all.length) % all.length));
  const C = open != null ? all[open] : null;

  const last = (it: Item) => {
    if (!it.tile) return <p className="fg-last">{money(P[P.length - 1][1], currency)}{perf != null && <small className={perf >= 0 ? "up" : "dn"}>{pct(perf, 0)}</small>}</p>;
    if (it.tile.series.length > 1) return <p className="fg-leg">{it.tile.series.map((s) => <span key={s.name}><i style={{ background: s.color }} />{s.name}</span>)}</p>;
    const v = it.tile.series[0].values, i = v.findLastIndex((x) => x != null);
    return <p className="fg-last">{fmtV(it.tile.kind, v[i], it.tile.currency)}<small>{(it.tile.labels ?? L)[i]}</small></p>;
  };
  const chart = (it: Item, big?: boolean) => (it.tile ? <Bars t={it.tile} labels={it.tile.labels ?? L} big={big} /> : <Price data={P} currency={currency} big={big} />);

  let k = -1;
  return (
    <>
      <div className="fg-bar">
        <nav className="fw-seg" aria-label="Période">
          <Link href="?onglet=fondamentaux&periode=annuel&vue=graphiques" scroll={false} aria-current={step === 1 ? "page" : undefined}>Annuel</Link>
          <Link href="?onglet=fondamentaux&periode=trimestriel&vue=graphiques" scroll={false} aria-current={step === 4 ? "page" : undefined}>Trimestriel</Link>
        </nav>
        <div className="fg-rg" aria-label="Durée">
          {([5, 10, 0] as const).map((r) => full || r === 5
            ? <button key={r} type="button" aria-pressed={range === r} onClick={() => setRange(r)}>{r ? `${r} ans` : "Max"}</button>
            : <Link key={r} href="/abonnement/choix?offre=premium" title="Réservé aux membres Premium">{r ? `${r} ans` : "Max"} 🔒</Link>)}
        </div>
      </div>
      {sections.map((s) => (
        <section key={s.title} className="fg-sec">
          {s.title && <h2>{s.title}</h2>}
          <div className="fg">
            {s.items.map((it) => { const id = ++k; return (
              <article className="fg-card" key={it.title}>
                <header>
                  <div><h3>{it.title}{it.note && <small>{it.note}</small>}</h3>{last(it)}</div>
                  <button type="button" className="fg-x" onClick={() => setOpen(id)} aria-label={`Agrandir : ${it.title}`} title="Agrandir">
                    <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.4"><path d="M9.5 2.5h4v4M6.5 13.5h-4v-4M13.5 2.5 9 7M2.5 13.5 7 9" /></svg>
                  </button>
                </header>
                {chart(it)}
              </article>
            ); })}
          </div>
        </section>
      ))}

      {extra > 0 && <button type="button" className="fg-more" aria-expanded={more} onClick={() => setMore(!more)}>{more ? "Voir moins" : "Voir tous les graphiques"}</button>}

      <dialog ref={dlg} className="fg-modal" onClose={() => setOpen(null)} onClick={(e) => e.target === e.currentTarget && setOpen(null)}
        onKeyDown={(e) => { if (e.key === "ArrowRight") go(1); if (e.key === "ArrowLeft") go(-1); }}>
        {C && (
          <div className="fg-in">
            <header>
              <div><h2>{C.title}{C.note && <small>{C.note}</small>}</h2>{last(C)}</div>
              <div className="fg-nav">
                <button type="button" onClick={() => go(-1)} aria-label="Graphique précédent">‹</button>
                <button type="button" onClick={() => go(1)} aria-label="Graphique suivant">›</button>
                <button type="button" onClick={() => setOpen(null)} aria-label="Fermer">✕</button>
              </div>
            </header>
            {chart(C, true)}
            {C.tile && (
              <div className="fg-table" ref={(el) => { if (el) el.scrollLeft = el.scrollWidth; }}>
                <table>
                  <thead><tr><th />{(C.tile.labels ?? L).map((l) => <th key={l}>{l}</th>)}</tr></thead>
                  <tbody>{C.tile.series.map((s) => <tr key={s.name}><th>{s.name}</th>{s.values.map((v, i) => <td key={i}>{fmtV(C.tile!.kind, v, C.tile!.currency)}</td>)}</tr>)}</tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </dialog>
    </>
  );
}
