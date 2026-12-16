import type { Transaction } from "@/db/schema";

export type Position = { symbol: string; currency: string; quantity: number; avgCost: number; invested: number; realized: number; fees: number };

/** Positions à partir des transactions (coût moyen pondéré ; une vente ne change pas le PRU). */
export function positionsFrom(txs: Transaction[]): Position[] {
  const map = new Map<string, Position>();
  for (const t of [...txs].sort((a, b) => a.tradeDate.localeCompare(b.tradeDate) || +a.createdAt - +b.createdAt)) {
    const p = map.get(t.symbol) ?? { symbol: t.symbol, currency: t.currency, quantity: 0, avgCost: 0, invested: 0, realized: 0, fees: 0 };
    p.fees += t.fees;
    if (t.type === "buy") {
      const cost = p.avgCost * p.quantity + t.price * t.quantity + t.fees;
      p.quantity += t.quantity;
      p.avgCost = p.quantity ? cost / p.quantity : 0;
    } else {
      const q = Math.min(t.quantity, p.quantity);
      p.realized += (t.price - p.avgCost) * q - t.fees;
      p.quantity -= q;
      if (p.quantity < 1e-9) { p.quantity = 0; p.avgCost = 0; }
    }
    p.invested = p.avgCost * p.quantity;
    map.set(t.symbol, p);
  }
  return [...map.values()];
}

/** Quantité détenue à chaque date d'une série (pour l'historique de valeur). */
export function quantityAt(txs: Transaction[], symbol: string, dates: string[]) {
  const ts = txs.filter((t) => t.symbol === symbol).sort((a, b) => a.tradeDate.localeCompare(b.tradeDate));
  let q = 0, j = 0;
  return dates.map((d) => {
    while (j < ts.length && ts[j].tradeDate <= d) { q += ts[j].type === "buy" ? ts[j].quantity : -ts[j].quantity; j++; }
    return Math.max(0, q);
  });
}
