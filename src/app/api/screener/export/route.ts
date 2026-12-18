import { getUser } from "@/lib/auth";
import { isPremium } from "@/lib/billing";
import { runQuery } from "@/lib/screener/store";
import { NUM_FIELDS, countryFr, sanitize } from "@/lib/screener/fields";

export const dynamic = "force-dynamic";

/** Export CSV de tous les résultats du filtre (Premium). Valeurs brutes : % en pourcentage, montants en euros. */
export async function POST(req: Request) {
  const u = await getUser();
  if (!u || !isPremium(u)) return new Response("Réservé aux membres Premium", { status: 403 });
  const form = await req.formData().catch(() => null);
  let raw: unknown = null;
  try { raw = JSON.parse(String(form?.get("q") ?? "null")); } catch { raw = null; }
  const res = await runQuery(sanitize(raw), { premium: true, all: true });
  const fields = NUM_FIELDS.filter((f) => f.available !== false);
  const esc = (s: unknown) => { const t = s == null ? "" : String(s); return /[";\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const num = (v: number | null, unit: string) => (v == null ? "" : String(unit === "pct" ? +(v * 100).toFixed(2) : unit === "eur" ? Math.round(v) : +v.toFixed(3)).replace(".", ","));
  const head = ["Ticker", "Entreprise", "Pays", "Secteur", "Place", "Devise", "Cours", "Date des derniers comptes", ...fields.map((f) => f.label + (f.unit === "pct" ? " (%)" : f.unit === "eur" ? " (€)" : ""))];
  const lines = res.rows.map((r) => [r.symbol, r.name, countryFr(r.country ?? ""), r.sector, r.exchange, r.currency, r.price == null ? "" : String(+r.price.toFixed(4)).replace(".", ","), r.finEnd ?? "", ...fields.map((f) => num(r.values[f.key], f.unit))].map(esc).join(";"));
  const body = "\ufeff" + [head.map(esc).join(";"), ...lines].join("\n");
  return new Response(body, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="marketkap-screener-${new Date().toISOString().slice(0, 10)}.csv"` } });
}
