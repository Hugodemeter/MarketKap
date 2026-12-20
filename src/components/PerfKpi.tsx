"use client";
import { useMemo, useState } from "react";
import { pct, tone } from "@/lib/format";
import { Icon } from "./Icon";
import { Spark } from "./Viz";

const PER: [string, string][] = [["1J", "1d"], ["1S", "1w"], ["1M", "1m"], ["YTD", "ytd"], ["1A", "1y"], ["Max", "all"]];

/** KPI « Performance » du portefeuille : moyenne simple des performances des actions détenues, période au choix (1J à Max). */
export function PerfKpi({ curves, perfs }: { curves: Record<string, { time: string; value: number }[]>; perfs: Record<string, number | null> }) {
  const [per, setPer] = useState("1y");
  const perf = perfs[per] ?? null;
  const spark = useMemo(() => { const c = (curves[per] ?? []).map((p) => p.value); return c.filter((_, i) => i % Math.max(1, Math.ceil(c.length / 60)) === 0 || i === c.length - 1); }, [curves, per]);
  return (
    <div className="kpi">
      <div className="k-hd"><span className="k-ic"><Icon name="chart" /></span>Performance</div>
      <nav className="k-per" aria-label="Période">{PER.map(([l, c]) => <button key={c} type="button" aria-pressed={per === c} onClick={() => setPer(c)}>{l}</button>)}</nav>
      <div><div className={`k-v ${tone(perf)}`}>{perf == null || !Number.isFinite(perf) ? "—" : pct(perf)}</div></div>
      <div className="k-viz"><Spark values={spark} w={120} h={34} color="#0a0a0a" /></div>
    </div>
  );
}
