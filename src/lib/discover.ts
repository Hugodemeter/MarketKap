/** Listes de découverte : thèmes et valeurs les plus suivies (symboles au format EODHD). */
export const THEMES: { key: string; name: string; symbols: string[] }[] = [
  { key: "luxe", name: "Luxe", symbols: ["MC.PA", "RMS.PA", "CDI.PA", "KER.PA", "RACE.MI", "EL.PA", "OR.PA"] },
  { key: "ia", name: "IA et semi-conducteurs", symbols: ["NVDA.US", "ASML.AS", "AMD.US", "AVGO.US", "IFX.XETRA", "MSFT.US", "GOOGL.US"] },
  { key: "defense", name: "Défense et aéronautique", symbols: ["AIR.PA", "SAF.PA", "HO.PA", "RHM.XETRA", "BA.LSE", "LDO.MI"] },
  { key: "sante", name: "Santé", symbols: ["NOVO-B.CO", "LLY.US", "AZN.LSE", "SAN.PA", "NOVN.SW"] },
  { key: "energie", name: "Énergie et transition", symbols: ["TTE.PA", "SHEL.LSE", "IBE.MC", "ENR.XETRA", "SU.PA", "AI.PA"] },
  { key: "cyber", name: "Cybersécurité", symbols: ["CRWD.US", "PANW.US", "FTNT.US", "ZS.US", "CAP.PA"] },
  { key: "conso", name: "Grandes marques", symbols: ["AAPL.US", "AMZN.US", "NESN.SW", "RI.PA", "SPOT.US", "NFLX.US"] },
];

export const POPULAR = ["MC.PA", "AAPL.US", "NVDA.US", "ASML.AS", "TTE.PA", "AIR.PA", "MSFT.US", "SAP.XETRA", "RMS.PA", "TSLA.US", "SU.PA", "META.US"];

/**
 * Univers passé au crible de la méthode sur la page Découvrir et le tableau de bord.
 * Que des vraies sociétés américaines de croissance, dans le bas du S&P 500 (mid et petites large caps),
 * car leurs comptes sont publics et gratuits (SEC). Les européennes y entreront avec la clé EODHD.
 */
export const SCREEN_UNIVERSE = [
  "AXON.US", "DECK.US", "PODD.US", "TYL.US", "PTC.US", "FTNT.US", "CPRT.US", "ODFL.US", "MPWR.US", "TTWO.US",
  "DXCM.US", "IDXX.US", "VST.US", "GDDY.US", "ERIE.US", "FIX.US", "TPL.US", "HUBB.US", "SMCI.US", "LULU.US",
  "WST.US", "ALGN.US", "CEG.US", "NRG.US", "TKO.US", "APP.US", "HOOD.US", "DDOG.US", "EME.US", "WSM.US",
  "FICO.US", "ANET.US", "CRWD.US", "PLTR.US", "DASH.US", "UBER.US",
];

/** Les symboles fictifs de la démo n'ont pas de place de cotation (pas de point). */
export const isRealSymbol = (s: string) => s.includes(".");
