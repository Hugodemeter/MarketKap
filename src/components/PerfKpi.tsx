"use client";
import { useMemo, useState } from "react";
import { pct, tone } from "@/lib/format";
import { Icon } from "./Icon";
import { Spark } from "./Viz";

const PER: [string, string][] = [["1J", "1d"], ["1S", "1w"], ["1M", "1m"], ["YTD", "ytd"], ["1A", "1y"], ["Max", "all"]];

/** Date de début de la période (AAAA-MM-JJ). */
function since(per: string) {
  const d = new Date();
  if (per === "ytd") return `${d.getFullYear()}-01-01`;
  const days = per === "1w" ? 7 : per === "1m" ? 31 : per === "1y" ? 365 : 0;
  return days ? new Date(Date.now() - days * 864e5).toISOString().slice(0, 10) : "";
}

/** KPI « Performance » du portefeuille : positions actuelles, période au choix (1J à Max). */
export function PerfKpi({ points, dayPct }: { points: { time: string; value: number }[]; dayPct: number | null }) {
  const [per, setPer] = useState("1y");
  const curve = useMemo(() => {
    const from = since(per);
    const v = points.filter((p) => p.time >= from).map((p) => p.value);
    // Le point de départ est la dernière clôture avant la période, pour mesurer toute la période.
    const before = points.filter((p) => p.time < from).at(-1)?.value;
    return before != null && from ? [before, ...v] : v;
  }, [points, per]);
  const perf = per === "1d" ? dayPct : curve.length > 1 && curve[0] > 0 ? curve.at(-1)! / curve[0] - 1 : null;
  const spark = per === "1d" ? points.slice(-2).map((p) => p.value) : curve.filter((_, i) => i % Math.max(1, Math.ceil(curve.length / 60)) === 0 || i === curve.length - 1);
  return (
    <div className="kpi">
      <div className="k-hd"><span className="k-ic"><Icon name="chart" /></span>Performance</div>
      <nav className="k-per" aria-label="Période">{PER.map(([l, c]) => <button key={c} type="button" aria-pressed={per === c} onClick={() => setPer(c)}>{l}</button>)}</nav>
      <div><div className={`k-v ${tone(perf)}`}>{perf == null || !Number.isFinite(perf) ? "—" : pct(perf)}</div></div>
      <div className="k-viz"><Spark values={spark} w={120} h={34} color="#0a0a0a" /></div>
    </div>
  );
}
