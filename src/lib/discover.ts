/** Listes de découverte : thèmes et valeurs les plus suivies (symboles au format EODHD). */
type Match = (c: { industry: string; sector: string; size: number }) => boolean;
export type Theme = {
  key: string; name: string;
  /** Titre de la page du thème : début en noir, fin en dégradé. */
  title: [string, string];
  /** Valeurs phares : vignette du thème et tendances du jour. */
  symbols: string[];
  /** Suite de la liste, choisie à la main. */
  more?: string[];
  /** Ou toutes les sociétés du référentiel qui exercent cette activité. */
  match?: Match;
};
const list = (s: string) => s.split(" ");
const ENERGIE = new Set(["Power Producers & Renewables", "Electric Utilities"]);
export const THEMES: Theme[] = [
  { key: "luxe", name: "Luxe", title: ["Le", "luxe"], symbols: ["MC.PA", "RMS.PA", "CDI.PA", "KER.PA", "RACE.MI", "EL.PA", "OR.PA"],
    more: list("CFR.SW EL.US MONC.MI PUIG.MC BC.MI UHR.SW BRBY.LSE TPR.US RL.US 1929.HK 4911.TSE PNDORA.CO BOSS.XETRA ITP.PA ZGN.US SIG.US P911.XETRA CPRI.US SFER.MI AML.LSE") },
  { key: "ia", name: "IA et semi-conducteurs", title: ["IA", "et semi-conducteurs"], symbols: ["NVDA.US", "ASML.AS", "AMD.US", "AVGO.US", "IFX.XETRA", "MSFT.US", "GOOGL.US"],
    more: list("META.US AMZN.US ORCL.US PLTR.US 2330.TW 005930.KO 000660.KO CRM.US NOW.US SNOW.US ADBE.US IBM.US CRWV.US NBIS.US ANET.US SMCI.US DELL.US"), match: (c) => c.industry === "Semiconductors & Chip Equipment" && c.size >= 2 },
  { key: "defense", name: "Défense et aéronautique", title: ["Défense", "et aéronautique"], symbols: ["AIR.PA", "SAF.PA", "HO.PA", "RHM.XETRA", "BA.LSE", "LDO.MI"], match: (c) => c.industry === "Aerospace & Defense" },
  { key: "sante", name: "Santé", title: ["La", "santé"], symbols: ["NOVO-B.CO", "LLY.US", "AZN.LSE", "SAN.PA", "NOVN.SW"], match: (c) => c.sector === "Santé" },
  { key: "energie", name: "Énergie et transition", title: ["Énergie", "et transition"], symbols: ["TTE.PA", "SHEL.LSE", "IBE.MC", "ENR.XETRA", "SU.PA", "AI.PA"], match: (c) => c.sector === "Énergie" || ENERGIE.has(c.industry) },
  { key: "cyber", name: "Cybersécurité", title: ["La", "cybersécurité"], symbols: ["CRWD.US", "PANW.US", "FTNT.US", "ZS.US", "CAP.PA"],
    more: list("NET.US CHKP.US OKTA.US S.US RBRK.US SAIL.US GEN.US AKAM.US FFIV.US 4704.TSE QLYS.US TENB.US VRNS.US RPD.US SECT-B.ST NCC.LSE 053800.KQ FSECURE.HE HO.PA") },
  { key: "conso", name: "Grandes marques", title: ["Les", "grandes marques"], symbols: ["AAPL.US", "AMZN.US", "NESN.SW", "RI.PA", "SPOT.US", "NFLX.US"],
    more: list("KO.US PEP.US MCD.US NKE.US SBUX.US DIS.US PG.US COST.US WMT.US TSLA.US 7203.TSE 6758.TSE 7974.TSE 005930.KO MC.PA RMS.PA OR.PA BN.PA ADS.XETRA BMW.XETRA MBG.XETRA VOW3.XETRA ITX.MC HM-B.ST 9983.TSE ULVR.LSE DGE.LSE HEIA.AS ABNB.US BKNG.US UBER.US 1810.HK 9988.HK 0700.HK 005380.KO KHC.US MDLZ.US LULU.US TGT.US") },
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
