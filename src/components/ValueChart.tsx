"use client";
import { useEffect, useRef } from "react";
import { AreaSeries, ColorType, createChart, LineSeries, type Time } from "lightweight-charts";
import { useThemeColors } from "./useThemeColors";

/** Valeur du portefeuille et capital investi dans le temps. */
export function ValueChart({ points, currency }: { points: { time: string; value: number; invested: number }[]; currency: string }) {
  const box = useRef<HTMLDivElement>(null);
  const col = useThemeColors();
  useEffect(() => {
    if (!box.current || !col || points.length < 2) return;
    const fmt = new Intl.NumberFormat("fr-FR", { style: "currency", currency, maximumFractionDigits: 0 });
    const c = createChart(box.current, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: col["--panel"] }, textColor: col["--mute"], fontFamily: "Inter, sans-serif" },
      grid: { vertLines: { visible: false }, horzLines: { color: col["--line"] } },
      rightPriceScale: { borderVisible: false }, timeScale: { borderVisible: false },
      localization: { locale: "fr-FR", priceFormatter: (p: number) => fmt.format(p) },
      handleScroll: false, handleScale: false,
    });
    c.addSeries(AreaSeries, { lineColor: col["--accl"], topColor: col["--accl"].replace("rgb(", "rgba(").replace(")", ",.22)"), bottomColor: "rgba(0,0,0,0)", lineWidth: 2 })
      .setData(points.map((p) => ({ time: p.time as Time, value: p.value })));
    c.addSeries(LineSeries, { color: col["--mute"], lineWidth: 1, lineStyle: 2, priceLineVisible: false, lastValueVisible: false })
      .setData(points.map((p) => ({ time: p.time as Time, value: p.invested })));
    c.timeScale().fitContent();
    return () => c.remove();
  }, [points, col, currency]);
  if (points.length < 2) return <p className="mute">L'historique apparaîtra après votre première transaction.</p>;
  return (
    <>
      <div className="legend" style={{ marginBottom: 6 }}>
        <span style={{ ["--c" as string]: "var(--acc)" }}>Valeur</span>
        <span style={{ ["--c" as string]: "var(--mute)" }}>Montant investi</span>
      </div>
      <div ref={box} className="chart" style={{ height: 240 }} role="img" aria-label="Évolution de la valeur du portefeuille" />
    </>
  );
}
