import type { RatioGroup } from "@/lib/analysis";
import { compact, num, pct } from "@/lib/format";

export function Ratios({ groups, currency }: { groups: RatioGroup[]; currency: string }) {
  const show = (k: RatioGroup["items"][number]) =>
    k.value == null ? "—" : k.kind === "pct" ? pct(k.value, 1, false) : k.kind === "money" ? compact(k.value, currency) : k.kind === "years" ? `${num(k.value, 1)} ans` : num(k.value, 1);
  return (
    <>
      {groups.map((g) => (
        <section key={g.title} style={{ marginBottom: 24 }}>
          <h2>{g.title}</h2>
          <div className="ratios">
            {g.items.map((k) => <div key={k.label}><span className="mute sm">{k.label}</span><b>{show(k)}</b></div>)}
          </div>
        </section>
      ))}
      <p className="note">Flux sur les 12 derniers mois, dernier bilan publié, cours actuel. Dette totale = dettes financières + dettes locatives ; dette nette = dette totale − trésorerie − placements à court terme. ROE, ROA, ROIC et ROCE sur le bilan moyen de l&apos;année. ROIC = résultat opérationnel après impôt / (capitaux propres + dette nette).</p>
    </>
  );
}
