"use client";
import { useEffect, useRef, useState } from "react";
import type { ChartUnit, FinChart } from "@/lib/analysis";
import { compact, money, num, pct } from "@/lib/format";
import { openModal } from "@/lib/modal";

const fmtV = (u: ChartUnit, v: number | null | undefined, cur: string) =>
  v == null || !Number.isFinite(v) ? "—" : u === "pct" ? pct(v, 1, false) : u === "perShare" ? money(v, cur) : u === "x" ? `${num(v, 1)}x` : u === "count" ? compact(v) : compact(v, cur);

const fmtTick = (u: ChartUnit, v: number, cur: string) =>
  v === 0 ? "0" : trim(u === "pct" ? `${num(v * 100, Math.abs(v) < 0.1 && v !== 0 ? 1 : 0)} %` : u === "x" ? `${num(v, 0)}x` : u === "perShare" ? num(v, Math.abs(v) < 10 ? 2 : 0) : compact(v, u === "money" ? cur : undefined));
const trim = (s: string) => s.replace(/[,.]0+(?=\D|$)/, "");

/** Graduations « rondes » (1, 2, 2,5, 5 × 10^n) couvrant [lo, hi]. */
function ticks(lo: number, hi: number, n = 4) {
  if (hi === lo) hi = lo + 1;
  const raw = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw) ?? raw;
  const a = Math.floor(lo / step) * step, b = Math.ceil(hi / step) * step, out: number[] = [];
  for (let t = a; t <= b + step / 2; t += step) out.push(Math.round(t / step) * step);
  return out;
}

function Chart({ c, labels, cur, big }: { c: FinChart; labels: string[]; cur: string; big?: boolean }) {
  const [hov, setHov] = useState<number | null>(null);
  const n = labels.length;
  const W = big ? 900 : 340, H = big ? 360 : 168, L = big ? 64 : 46, R = 6, T = 10, B = big ? 46 : 34;
  const vals = (s: FinChart["series"][number], i: number) => s.values[i] ?? 0;
  const tops = labels.map((_, i) => (c.stacked ? [c.series.reduce((a, s) => a + Math.max(0, vals(s, i)), 0)] : c.series.map((s) => vals(s, i))));
  const all = tops.flat();
  const tk = ticks(Math.min(0, ...all), Math.max(0, ...all));
  const lo = tk[0], hi = tk.at(-1)!;
  const y = (v: number) => T + (H - T - B) * (1 - (v - lo) / (hi - lo || 1));
  const slot = (W - L - R) / n, groups = c.stacked ? 1 : c.series.length;
  const bw = Math.max(1.5, Math.min(big ? 22 : 9, (slot * 0.5) / groups));
  const every = Math.max(1, Math.ceil(n / (big ? 16 : 6)));
  const i = hov;
  return (
    <div className="fg-chart" onMouseLeave={() => setHov(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={c.title} style={{ aspectRatio: `${W}/${H}` }}>
        {tk.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className={t === 0 ? "zero" : "grid"} />
            <text x={L - 8} y={y(t)} dy="0.32em" textAnchor="end" className="tick">{fmtTick(c.unit, t, cur)}</text>
          </g>
        ))}
        {labels.map((lb, k) => {
          const x0 = L + slot * k + (slot - bw * groups) / 2;
          let acc = 0;
          return (
            <g key={lb + k} onMouseEnter={() => setHov(k)} className={i != null && i !== k ? "dim" : undefined}>
              <rect x={L + slot * k} y={T} width={slot} height={H - T - B} fill="transparent" />
              {c.series.map((s, j) => {
                const v = vals(s, k);
                if (c.stacked) {
                  const base = acc; acc += Math.max(0, v);
                  return <rect key={s.name} x={x0} width={bw} y={y(acc)} height={Math.max(0, y(base) - y(acc))} fill={s.color} rx={1} />;
                }
                return <rect key={s.name} x={x0 + j * bw} width={Math.max(1, bw - (groups > 1 ? 1 : 0))} y={Math.min(y(v), y(0))} height={Math.max(v ? 0.8 : 0, Math.abs(y(v) - y(0)))} fill={s.color} rx={1} />;
              })}
              {k % every === (n - 1) % every && (
                <text x={L + slot * (k + 0.5)} y={H - B + 12} className="xl" textAnchor="end" transform={`rotate(-40 ${L + slot * (k + 0.5)} ${H - B + 12})`}>{lb}</text>
              )}
            </g>
          );
        })}
      </svg>
      {i != null && (
        <div className="fg-tip" style={{ left: `${((L + slot * (i + 0.5)) / W) * 100}%` }} role="status">
          <span className="fg-tl">{labels[i]}</span>
          {c.series.map((s) => (
            <span key={s.name} className="fg-tr"><i style={{ background: s.color }} />{s.name}<b>{fmtV(c.unit, s.values[i], cur)}</b></span>
          ))}
        </div>
      )}
    </div>
  );
}

/** Données financières : grille blanche de mini-histogrammes, une carte par indicateur, agrandissable. */
export function FinGrid({ charts, labels, currency }: { charts: FinChart[]; labels: string[]; currency: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const dlg = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dlg.current;
    if (!d) return;
    if (open != null && !d.open) openModal(d);
    if (open == null && d.open) d.close();
  }, [open]);
  const go = (s: number) => setOpen((o) => (o == null ? o : (o + s + charts.length) % charts.length));
  const C = open != null ? charts[open] : null;
  const lastOf = (c: FinChart) => c.series.map((s) => [...s.values].reverse().find((v) => v != null) ?? null);

  return (
    <>
      <div className="fg">
        {charts.map((c, k) => (
          <article className="fg-card" key={c.key}>
            <header>
              <div>
                <h3>{c.title}</h3>
                {c.series.length > 1 ? (
                  <div className="fg-leg">{c.series.map((s) => <span key={s.name}><i style={{ background: s.color }} />{s.name}</span>)}</div>
                ) : (
                  <p className="fg-last">{fmtV(c.unit, lastOf(c)[0], currency)}<small> · {labels.at(-1)}</small></p>
                )}
              </div>
              <button type="button" className="fg-x" onClick={() => setOpen(k)} aria-label={`Agrandir : ${c.title}`} title="Agrandir">
                <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.3"><path d="M9.5 2.5h4v4M6.5 13.5h-4v-4M13.5 2.5 9 7M2.5 13.5 7 9" /></svg>
              </button>
            </header>
            <Chart c={c} labels={labels} cur={currency} />
          </article>
        ))}
      </div>

      <dialog ref={dlg} className="fg-modal" onClose={() => setOpen(null)} onClick={(e) => e.target === e.currentTarget && setOpen(null)}
        onKeyDown={(e) => { if (e.key === "ArrowRight") go(1); if (e.key === "ArrowLeft") go(-1); }}>
        {C && (
          <div className="fg-in">
            <header>
              <div>
                <h2>{C.title}</h2>
                <div className="fg-leg">{C.series.map((s) => <span key={s.name}><i style={{ background: s.color }} />{s.name}</span>)}</div>
              </div>
              <div className="fg-nav">
                <button type="button" onClick={() => go(-1)} aria-label="Indicateur précédent">‹</button>
                <select value={open!} onChange={(e) => setOpen(Number(e.target.value))} aria-label="Choisir un indicateur">
                  {charts.map((c, k) => <option key={c.key} value={k}>{c.title}</option>)}
                </select>
                <button type="button" onClick={() => go(1)} aria-label="Indicateur suivant">›</button>
                <button type="button" onClick={() => setOpen(null)} aria-label="Fermer">✕</button>
              </div>
            </header>
            <Chart c={C} labels={labels} cur={currency} big />
            <div className="fg-table" ref={(el) => { if (el) el.scrollLeft = el.scrollWidth; }}>
              <table>
                <thead><tr><th />{labels.map((l, i) => <th key={l + i}>{l}</th>)}</tr></thead>
                <tbody>
                  {C.series.map((s) => (
                    <tr key={s.name}><th><i style={{ background: s.color }} />{s.name}</th>{s.values.map((v, i) => <td key={i}>{fmtV(C.unit, v, currency)}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
