/** Indicatifs proposés à l'inscription (francophonie, Europe, Golfe, Amérique du Nord, puis le reste). */
export const DIAL_CODES: { iso: string; name: string; code: string }[] = [
  { iso: "FR", name: "France", code: "33" },
  { iso: "BE", name: "Belgique", code: "32" },
  { iso: "CH", name: "Suisse", code: "41" },
  { iso: "LU", name: "Luxembourg", code: "352" },
  { iso: "MC", name: "Monaco", code: "377" },
  { iso: "CA", name: "Canada", code: "1" },
  { iso: "AE", name: "Émirats arabes unis", code: "971" },
  { iso: "MA", name: "Maroc", code: "212" },
  { iso: "DZ", name: "Algérie", code: "213" },
  { iso: "TN", name: "Tunisie", code: "216" },
  { iso: "SN", name: "Sénégal", code: "221" },
  { iso: "CI", name: "Côte d'Ivoire", code: "225" },
  { iso: "CM", name: "Cameroun", code: "237" },
  { iso: "US", name: "États-Unis", code: "1" },
  { iso: "GB", name: "Royaume-Uni", code: "44" },
  { iso: "DE", name: "Allemagne", code: "49" },
  { iso: "ES", name: "Espagne", code: "34" },
  { iso: "IT", name: "Italie", code: "39" },
  { iso: "PT", name: "Portugal", code: "351" },
  { iso: "NL", name: "Pays-Bas", code: "31" },
  { iso: "IE", name: "Irlande", code: "353" },
  { iso: "AT", name: "Autriche", code: "43" },
  { iso: "SE", name: "Suède", code: "46" },
  { iso: "NO", name: "Norvège", code: "47" },
  { iso: "DK", name: "Danemark", code: "45" },
  { iso: "FI", name: "Finlande", code: "358" },
  { iso: "PL", name: "Pologne", code: "48" },
  { iso: "GR", name: "Grèce", code: "30" },
  { iso: "RO", name: "Roumanie", code: "40" },
  { iso: "CZ", name: "Tchéquie", code: "420" },
  { iso: "HU", name: "Hongrie", code: "36" },
  { iso: "TR", name: "Turquie", code: "90" },
  { iso: "IL", name: "Israël", code: "972" },
  { iso: "SA", name: "Arabie saoudite", code: "966" },
  { iso: "QA", name: "Qatar", code: "974" },
  { iso: "KW", name: "Koweït", code: "965" },
  { iso: "BH", name: "Bahreïn", code: "973" },
  { iso: "OM", name: "Oman", code: "968" },
  { iso: "LB", name: "Liban", code: "961" },
  { iso: "EG", name: "Égypte", code: "20" },
  { iso: "MU", name: "Maurice", code: "230" },
  { iso: "RE", name: "La Réunion", code: "262" },
  { iso: "GP", name: "Guadeloupe", code: "590" },
  { iso: "MQ", name: "Martinique", code: "596" },
  { iso: "GF", name: "Guyane", code: "594" },
  { iso: "NC", name: "Nouvelle-Calédonie", code: "687" },
  { iso: "PF", name: "Polynésie française", code: "689" },
  { iso: "HT", name: "Haïti", code: "509" },
  { iso: "MG", name: "Madagascar", code: "261" },
  { iso: "GA", name: "Gabon", code: "241" },
  { iso: "CD", name: "RD Congo", code: "243" },
  { iso: "CG", name: "Congo", code: "242" },
  { iso: "ML", name: "Mali", code: "223" },
  { iso: "BF", name: "Burkina Faso", code: "226" },
  { iso: "BJ", name: "Bénin", code: "229" },
  { iso: "TG", name: "Togo", code: "228" },
  { iso: "GN", name: "Guinée", code: "224" },
  { iso: "NE", name: "Niger", code: "227" },
  { iso: "MX", name: "Mexique", code: "52" },
  { iso: "BR", name: "Brésil", code: "55" },
  { iso: "AR", name: "Argentine", code: "54" },
  { iso: "IN", name: "Inde", code: "91" },
  { iso: "CN", name: "Chine", code: "86" },
  { iso: "HK", name: "Hong Kong", code: "852" },
  { iso: "SG", name: "Singapour", code: "65" },
  { iso: "JP", name: "Japon", code: "81" },
  { iso: "KR", name: "Corée du Sud", code: "82" },
  { iso: "TH", name: "Thaïlande", code: "66" },
  { iso: "AU", name: "Australie", code: "61" },
  { iso: "NZ", name: "Nouvelle-Zélande", code: "64" },
  { iso: "ZA", name: "Afrique du Sud", code: "27" },
];

/**
 * Valide « indicatif + numéro » et renvoie le format international « +33 612345678 ».
 * Le 0 national en tête est retiré (06… → +33 6…). Renvoie null si le numéro n'est pas plausible.
 */
export function normalizePhone(iso: string, raw: string): string | null {
  const c = DIAL_CODES.find((d) => d.iso === iso);
  if (!c) return null;
  let digits = raw.replace(/[\s().-]/g, "");
  if (!/^\+?\d+$/.test(digits)) return null;
  if (digits.startsWith("+")) { // numéro déjà international : on garde son indicatif s'il correspond
    if (!digits.startsWith("+" + c.code)) return null;
    digits = digits.slice(1 + c.code.length);
  } else if (digits.startsWith("00" + c.code)) digits = digits.slice(2 + c.code.length);
  digits = digits.replace(/^0+/, "");
  if (digits.length < 6 || digits.length + c.code.length > 15) return null;
  return `+${c.code} ${digits}`;
}

/** Retrouve le pays et le numéro national d'un numéro enregistré (« +33 612345678 »). */
export function splitPhone(stored?: string | null): { iso: string; number: string } {
  const s = (stored ?? "").trim();
  const m = s.match(/^\+(\d{1,4})\s*(.*)$/);
  if (m) {
    const byCode = DIAL_CODES.filter((d) => s.replace(/\s/g, "").startsWith("+" + d.code)).sort((a, b) => b.code.length - a.code.length)[0];
    if (byCode) return { iso: byCode.iso, number: s.replace(/\s/g, "").slice(1 + byCode.code.length) };
  }
  return { iso: "FR", number: s };
}
