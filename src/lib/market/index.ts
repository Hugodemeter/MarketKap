import "server-only";
import { demoProvider } from "./demo";
import { eodhdProvider } from "./eodhd";
import { fmpProvider } from "./fmp";
import type { MarketProvider } from "./types";

/** EODHD en priorité (Europe), puis FMP, sinon données de démonstration. */
export const market: MarketProvider = process.env.EODHD_API_KEY ? eodhdProvider : process.env.FMP_API_KEY ? fmpProvider : demoProvider;
export const BASE_CURRENCY = process.env.BASE_CURRENCY || "EUR";
export type * from "./types";
