const cache = new Map<string, Intl.NumberFormat>();
const fmt = (opts: Intl.NumberFormatOptions) => {
  const k = JSON.stringify(opts);
  let f = cache.get(k);
  if (!f) cache.set(k, (f = new Intl.NumberFormat("fr-FR", opts)));
  return f;
};
const ok = (v: number | null | undefined): v is number => v != null && isFinite(v);
const z = (v: number, d: number) => (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v); // évite « -0 »

export const num = (v: number | null | undefined, d = 2) => (ok(v) ? fmt({ minimumFractionDigits: d, maximumFractionDigits: d }).format(z(v, d)) : "—");
/** Devises sans centimes (yen, won, roupie indonésienne, peso chilien). */
const WHOLE = new Set(["JPY", "KRW", "IDR", "CLP"]);
export const money = (v: number | null | undefined, cur = "EUR", d = WHOLE.has(cur) ? 0 : 2) =>
  ok(v) ? fmt({ style: "currency", currency: cur, minimumFractionDigits: d, maximumFractionDigits: d }).format(z(v, d)) : "—";
export const pct = (v: number | null | undefined, d = 1, sign = true) => {
  if (!ok(v)) return "—";
  const r = z(v, d + 2); // évite « -0,0 % »
  return (sign && r > 0 ? "+" : "") + fmt({ style: "percent", minimumFractionDigits: d, maximumFractionDigits: d }).format(r);
};
/** 1,23 Md / 456 M / 12 k */
export const compact = (v: number | null | undefined, cur?: string) => {
  if (!ok(v)) return "—";
  const a = Math.abs(v);
  const [n, u] = a >= 1e12 ? [v / 1e12, " Bn"] : a >= 1e9 ? [v / 1e9, " Md"] : a >= 1e6 ? [v / 1e6, " M"] : a >= 1e3 ? [v / 1e3, " k"] : [v, ""];
  return num(n, Math.abs(n) >= 100 ? 0 : Math.abs(n) >= 10 ? 1 : 2) + u + (cur ? " " + symbolOf(cur) : "");
};
export const symbolOf = (cur: string) => ({ EUR: "€", USD: "$", GBP: "£", JPY: "¥", CHF: "CHF" })[cur] ?? cur;
export const tone = (v: number | null | undefined) => (ok(v) && Math.abs(v) >= 5e-4 ? (v > 0 ? "up" : "dn") : "");
