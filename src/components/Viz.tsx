import { Icon } from "./Icon";

/** Petite courbe de tendance (SVG serveur). */
export function Spark({ values, w = 90, h = 32, color = "var(--acc)" }: { values: number[]; w?: number; h?: number; color?: string }) {
  if (values.length < 2) return null;
  const lo = Math.min(...values), hi = Math.max(...values), rg = hi - lo || 1;
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * w).toFixed(1)},${(h - 2 - ((v - lo) / rg) * (h - 4)).toFixed(1)}`).join(" ");
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <polyline points={pts} fill="none" stroke={color} strokeWidth="1.25" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

/** Mini-histogramme décoratif pour les cartes KPI. */
export function MiniBars({ values, hi = false }: { values: number[]; hi?: boolean }) {
  if (!values.length) return null;
  const max = Math.max(...values.map(Math.abs)) || 1;
  return (
    <svg width={values.length * 12} height="56" aria-hidden="true">
      {values.map((v, i) => {
        const hgt = Math.max(6, (Math.abs(v) / max) * 52);
        const last = i === values.length - 1;
        return <rect key={i} x={i * 12} y={56 - hgt} width="8" height={hgt} rx="4" fill={hi ? (last ? "var(--accink)" : "#ffffff55") : last ? "var(--acc)" : "var(--bar)"} />;
      })}
    </svg>
  );
}

export const PALETTE = ["var(--acc)", "var(--vio)", "#b7b7b7", "#b5b5b5", "#a0a0a0", "#d4d4d4", "#9a9a9a", "#9aa19b"];

/** Anneau de répartition. */
export function Donut({ parts, label, sub }: { parts: [string, number][]; label: string; sub?: string }) {
  const total = parts.reduce((s, [, v]) => s + v, 0) || 1;
  const R = 70, C = 2 * Math.PI * R;
  let acc = 0;
  return (
    <svg viewBox="0 0 180 180" role="img" aria-label={`Répartition : ${parts.map(([n, v]) => `${n} ${Math.round((v / total) * 100)} %`).join(", ")}`}>
      <circle cx="90" cy="90" r={R} fill="none" stroke="var(--panel2)" strokeWidth="22" />
      {parts.map(([n, v], i) => {
        const len = (v / total) * C;
        const el = <circle key={n} cx="90" cy="90" r={R} fill="none" stroke={PALETTE[i % PALETTE.length]} strokeWidth="22" strokeDasharray={`${Math.max(0, len - 3)} ${C}`} strokeDashoffset={-acc} transform="rotate(-90 90 90)" strokeLinecap="round" />;
        acc += len;
        return el;
      })}
      <text x="90" y={sub ? 86 : 95} textAnchor="middle" fill="var(--ink)" fontSize="20" fontWeight="400">{label}</text>
      {sub && <text x="90" y="106" textAnchor="middle" fill="var(--mute)" fontSize="11">{sub}</text>}
    </svg>
  );
}

export function Kpi({ icon, title, value, unit, sub, hi, viz }: { icon: string; title: string; value: string; unit?: string; sub?: React.ReactNode; hi?: boolean; viz?: React.ReactNode }) {
  return (
    <div className={`kpi${hi ? " hi" : ""}`}>
      <div className="k-hd"><span className="k-ic"><Icon name={icon} /></span>{title}</div>
      <div><div className="k-v">{value}{unit && <small className="k-u">{unit}</small>}</div>{sub && <div className="k-s">{sub}</div>}</div>
      {viz && <div className="k-viz">{viz}</div>}
    </div>
  );
}
