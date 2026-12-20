"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { AreaSeries, CandlestickSeries, ColorType, createChart, HistogramSeries, LineSeries, TrackingModeExitMode, type IChartApi, type Time } from "lightweight-charts";
import { rsi, sma } from "@/lib/analysis";
import type { Bar } from "@/lib/market/types";
import { useThemeColors } from "./useThemeColors";

const PERIODS: [string, number][] = [["1 m", 21], ["3 m", 63], ["6 m", 126], ["1 an", 252], ["3 ans", 756], ["5 ans", 1260], ["Max", 0]];

export function PriceChart({ bars, currency }: { bars: Bar[]; currency: string }) {
  const box = useRef<HTMLDivElement>(null);
  const chart = useRef<IChartApi | null>(null);
  const col = useThemeColors();
  const [period, setPeriod] = useState(252);
  const [kind, setKind] = useState<"line" | "candle">("line");
  const [show, setShow] = useState({ ma50: true, ma200: true, vol: true, rsi: true });

  const closes = useMemo(() => bars.map((b) => b.close), [bars]);
  const ind = useMemo(() => ({ ma50: sma(closes, 50), ma200: sma(closes, 200), rsi: rsi(closes) }), [closes]);

  useEffect(() => {
    if (!box.current || !col || !bars.length) return;
    const fmt = new Intl.NumberFormat("fr-FR", { style: "currency", currency, maximumFractionDigits: 2 });
    const c = createChart(box.current, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: "transparent" }, textColor: col["--mute"], fontFamily: "Inter, sans-serif", panes: { separatorColor: col["--line"] } },
      grid: { vertLines: { visible: false }, horzLines: { color: col["--line"] } },
      rightPriceScale: { borderVisible: false },
      timeScale: { borderVisible: false },
      localization: { locale: "fr-FR", priceFormatter: (p: number) => fmt.format(p) },
      // Mobile : le doigt qui glisse déplace le curseur et affiche les valeurs (pas de défilement du graphique).
      handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: false, vertTouchDrag: false },
      trackingMode: { exitMode: TrackingModeExitMode.OnTouchEnd },
      crosshair: { horzLine: { labelBackgroundColor: col["--ink"] }, vertLine: { labelBackgroundColor: col["--ink"] } },
    });
    chart.current = c;
    const t = (i: number) => bars[i].time as Time;
    if (kind === "candle") {
      c.addSeries(CandlestickSeries, { upColor: col["--up"], downColor: col["--dn"], wickUpColor: col["--up"], wickDownColor: col["--dn"], borderVisible: false })
        .setData(bars.map((b) => ({ time: b.time as Time, open: b.open, high: b.high, low: b.low, close: b.close })));
    } else {
      c.addSeries(AreaSeries, { lineColor: "#0E2EFF", topColor: "rgba(14,46,255,.10)", bottomColor: "rgba(14,46,255,0)", lineWidth: 1 })
        .setData(bars.map((b) => ({ time: b.time as Time, value: b.close })));
    }
    const line = (vals: (number | null)[], color: string, pane = 0, style = 0) => {
      const s = c.addSeries(LineSeries, { color, lineWidth: 1, lineStyle: style, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }, pane);
      s.setData(vals.flatMap((v, i) => (v == null ? [] : [{ time: t(i), value: v }])));
      return s;
    };
    if (show.ma50) line(ind.ma50, col["--mute"], 0, 2);
    if (show.ma200) line(ind.ma200, col["--ink"]);
    if (show.vol) {
      c.addSeries(HistogramSeries, { priceScaleId: "vol", priceFormat: { type: "volume" }, color: col["--line"], lastValueVisible: false, priceLineVisible: false })
        .setData(bars.map((b) => ({ time: b.time as Time, value: b.volume })));
      c.priceScale("vol").applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    }
    if (show.rsi) {
      const r = line(ind.rsi, col["--ink"], 1);
      r.applyOptions({ lastValueVisible: true, priceFormat: { type: "custom", formatter: (v: number) => v.toFixed(0) } });
      r.createPriceLine({ price: 70, color: col["--dn"], lineStyle: 2, lineWidth: 1, axisLabelVisible: false });
      r.createPriceLine({ price: 30, color: col["--up"], lineStyle: 2, lineWidth: 1, axisLabelVisible: false });
      c.panes()[1]?.setHeight(110);
    }
    return () => { c.remove(); chart.current = null; };
  }, [bars, col, kind, show, ind, currency]);

  useEffect(() => {
    const c = chart.current;
    if (!c || !bars.length) return;
    const n = bars.length;
    if (!period || period >= n) c.timeScale().fitContent();
    else c.timeScale().setVisibleLogicalRange({ from: n - period, to: n - 1 });
  }, [period, bars, col, kind, show]);

  if (!bars.length) return <p className="mute">Historique de cours indisponible.</p>;
  const toggle = (k: keyof typeof show) => setShow((s) => ({ ...s, [k]: !s[k] }));
  return (
    <div className="stackv" style={{ gap: 12 }}>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div className="seg" role="group" aria-label="Période">
          {PERIODS.map(([l, n]) => <button key={l} aria-pressed={period === n} onClick={() => setPeriod(n)}>{l}</button>)}
        </div>
        <div className="seg" role="group" aria-label="Type de graphique">
          <button aria-pressed={kind === "line"} onClick={() => setKind("line")}>Ligne</button>
          <button aria-pressed={kind === "candle"} onClick={() => setKind("candle")}>Bougies</button>
        </div>
      </div>
      <div className="seg" role="group" aria-label="Indicateurs">
        <button aria-pressed={show.ma50} onClick={() => toggle("ma50")}>MM 50</button>
        <button aria-pressed={show.ma200} onClick={() => toggle("ma200")}>MM 200</button>
        <button aria-pressed={show.vol} onClick={() => toggle("vol")}>Volume</button>
        <button aria-pressed={show.rsi} onClick={() => toggle("rsi")}>RSI 14</button>
      </div>
      <div ref={box} className="chart" style={{ height: show.rsi ? 480 : 380 }} role="img" aria-label="Graphique du cours" />
      <p className="note" style={{ margin: 0 }}>MM : moyenne mobile en jours de bourse. RSI au-dessus de 70 : zone de surachat ; sous 30 : survente.</p>
    </div>
  );
}
