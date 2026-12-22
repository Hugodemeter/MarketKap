import { NextResponse, type NextRequest } from "next/server";
import { getUser } from "@/lib/auth";
import { market } from "@/lib/market";
import { indexQuotes, lightQuotes, nameOf, sectorOf } from "@/lib/market/catalog";
import { aiEnabled } from "@/lib/ai";
import { whyMoves } from "@/lib/why";

// Recherche web de Claude : jusqu'à ~45 s au premier affichage du jour, ensuite gardée en base.
export const maxDuration = 60;

/** Secteurs américains → ETF sectoriels SPDR (comparaison du jour). */
const SECTOR_ETF: Record<string, string> = {
  Technologie: "XLK.US", Santé: "XLV.US", Finance: "XLF.US", "Consommation cyclique": "XLY.US", "Consommation de base": "XLP.US",
  Énergie: "XLE.US", Industrie: "XLI.US", Matériaux: "XLB.US", "Services publics": "XLU.US", Immobilier: "XLRE.US", "Services de communication": "XLC.US",
};

/** Indice de référence selon la place de cotation. */
function benchOf(sym: string) {
  if (sym.endsWith(".US")) return "S&P 500";
  if (sym.endsWith(".PA")) return "CAC 40";
  if (/\.(XETRA|DE|F)$/.test(sym)) return "DAX";
  // Hors d'Europe, aucun des indices suivis n'est un point de comparaison juste.
  if (/\.(TSE|HK|SHG|SHE|KO|KQ|TW|TWO|NSE|BSE|SG|BK|KLSE|JK|AU|NZ|TA|SR|QA|JSE|TO|V|SA|MX|SN)$/.test(sym)) return "";
  return "Euro Stoxx 50";
}

export type ResumeLine = {
  symbol: string; changePct: number | null;
  bench: { name: string; changePct: number } | null;
  sector: { name: string; changePct: number } | null;
  news: { title: string; source?: string; date: string }[];
  /** 1 à 2 phrases trouvées sur le web par Claude (sans lien). */
  why?: string;
};

/** « Pourquoi ça bouge » : variation du jour de chaque ligne, comparée à son marché et à son secteur, avec l'actualité des 48 dernières heures. */
export async function GET(req: NextRequest) {
  if (!(await getUser())) return NextResponse.json({ error: "non connecté" }, { status: 401 });
  const syms = [...new Set((req.nextUrl.searchParams.get("s") ?? "").split(",").map((s) => s.trim()).filter(Boolean))].slice(0, 30);
  if (!syms.length) return NextResponse.json({ lines: [] });
  const sectorEtfs = [...new Set(syms.filter((s) => s.endsWith(".US")).map((s) => SECTOR_ETF[sectorOf(s) ?? ""]).filter(Boolean))];
  const since = new Date(Date.now() - 2 * 86400_000).toISOString().slice(0, 10);
  const [quotes, etfs, idx, news] = await Promise.all([
    lightQuotes(syms).catch(() => []),
    lightQuotes(sectorEtfs).catch(() => []),
    indexQuotes().catch(() => []),
    Promise.all(syms.map((s) => market.news(s).catch(() => []))),
  ]);
  const q = new Map(quotes.map((x) => [x.symbol, x.changePct]));
  const e = new Map(etfs.map((x) => [x.symbol, x.changePct]));
  const lines: ResumeLine[] = syms.map((s, i) => {
    const b = idx.find((x) => x.name === benchOf(s));
    const sec = sectorOf(s), etf = s.endsWith(".US") ? SECTOR_ETF[sec ?? ""] : undefined;
    return {
      symbol: s,
      changePct: q.get(s) ?? null,
      bench: b ? { name: b.name, changePct: b.changePct } : null,
      sector: etf && e.has(etf) ? { name: sec!, changePct: e.get(etf)! } : null,
      news: news[i].filter((n) => n.date >= since).slice(0, 2).map((n) => ({ title: n.title, source: n.source, date: n.date })),
    };
  });
  // Raisons concrètes par l'IA pour les lignes qui bougent (≥ 0,5 %).
  const moving = lines.filter((l) => l.changePct != null && Math.abs(l.changePct) >= 0.005);
  const why = await whyMoves(moving.map((l) => ({ symbol: l.symbol, name: nameOf(l.symbol) ?? l.symbol, changePct: l.changePct!, bench: l.bench ? `${l.bench.name} ${(l.bench.changePct * 100).toFixed(1)} %` : undefined })));
  for (const l of lines) { const w = why.get(l.symbol); if (w) l.why = w; }
  return NextResponse.json({ lines, ai: aiEnabled() }, { headers: { "Cache-Control": "private, max-age=300" } });
}
