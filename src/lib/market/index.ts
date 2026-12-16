import "server-only";
import { demoProvider } from "./demo";
import { fmpProvider } from "./fmp";
import type { MarketProvider } from "./types";

export const market: MarketProvider = process.env.FMP_API_KEY ? fmpProvider : demoProvider;
export const BASE_CURRENCY = process.env.BASE_CURRENCY || "EUR";
export type * from "./types";
