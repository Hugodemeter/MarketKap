import "server-only";
import { market } from "./index";
import { COMPANY_CURRENCY, ratesFrom, USD_RATES, type UsdRates } from "./usd";

/** Paires cotées « 1 unité = N dollars » ; les autres se lisent à l'envers (USDJPY), bien plus précis pour le yen, le won ou la roupie. */
const DIRECT = new Set(["EUR", "GBP", "AUD", "NZD"]);
const pair = (a: string, b: string) => (market.id === "eodhd" ? `${a}${b}.FOREX` : market.id === "fmp" ? `${a}${b}` : `${a}${b}=X.FX`);

/** Historique du taux d'une devise en dollars. `years` : 1 pour les listes, 30 pour une fiche. null si la source ne répond pas. */
export async function usdRates(from: string | null | undefined, years = 1): Promise<UsdRates | null> {
  if (!from) return null;
  if (from === COMPANY_CURRENCY) return USD_RATES;
  const direct = DIRECT.has(from);
  const bars = await market.history(direct ? pair(from, COMPANY_CURRENCY) : pair(COMPANY_CURRENCY, from), years).catch(() => []);
  return ratesFrom(from, bars, !direct);
}

export type Usd = { value: (v: number, currency: string) => number; currency: (currency: string) => string; rate: (currency: string) => number };
/** Convertisseur au taux du jour pour une liste de montants en devises mêlées. Devise sans taux : montant et symbole d'origine. */
export async function usdConverter(currencies: string[]): Promise<Usd> {
  const list = [...new Set(currencies)];
  const m = new Map(await Promise.all(list.map(async (c) => [c, (await usdRates(c))?.now] as const)));
  const rate = (c: string) => m.get(c) ?? 1;
  return { rate, value: (v, c) => v * rate(c), currency: (c) => (m.get(c) != null ? COMPANY_CURRENCY : c) };
}

/** Liste de cours affichée en dollars. */
export async function usdPrices<T extends { price: number; currency: string }>(list: T[]): Promise<T[]> {
  const u = await usdConverter(list.map((x) => x.currency));
  return list.map((x) => ({ ...x, price: u.value(x.price, x.currency), currency: u.currency(x.currency) }));
}
