import "server-only";
import { catalogProvider } from "./catalog";
import { eodhdProvider } from "./eodhd";
import { fmpProvider } from "./fmp";
import type { MarketProvider } from "./types";

/** EODHD en priorité (Europe), puis FMP, sinon référentiel embarqué (~58 000 actions et ETF réels) + entreprises de démonstration. */
export const market: MarketProvider = process.env.EODHD_API_KEY ? eodhdProvider : process.env.FMP_API_KEY ? fmpProvider : catalogProvider;
export const BASE_CURRENCY = process.env.BASE_CURRENCY || "EUR";
export type * from "./types";
