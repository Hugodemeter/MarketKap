"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";

export type Opt = { value: string; label: string };
type Values = Partial<Record<"theme" | "secteur" | "pays" | "taille" | "tri" | "q" | "vue", string>>;

/** Adresse de la liste avec un filtre changé (vide = retiré). */
const href = (path: string, v: Values, o: Values) => {
  const p = new URLSearchParams(Object.entries({ ...v, ...o }).filter(([, x]) => x) as [string, string][]).toString();
  return p ? `${path}?${p}` : path;
};

/** Recherche dans la liste : l'adresse suit la frappe, la page reste en place. */
export function CompanySearch({ values, placeholder }: { values: Values; placeholder: string }) {
  const router = useRouter(), path = usePathname();
  const [q, setQ] = useState(values.q ?? "");
  const latest = useRef(values);
  useEffect(() => { latest.current = values; });
  useEffect(() => {
    if (q.trim() === (latest.current.q ?? "")) return;
    const t = setTimeout(() => router.replace(href(path, latest.current, { q: q.trim() }), { scroll: false }), 300);
    return () => clearTimeout(t);
  }, [q, path, router]);
  return (
    <div className="srch">
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} aria-label={placeholder} autoComplete="off" enterKeyHint="search" />
    </div>
  );
}

function Pill({ label, value, options, groups, onChange }: { label: string; value?: string; options?: Opt[]; groups?: { label: string; options: Opt[] }[]; onChange: (v: string) => void }) {
  const all = [...(options ?? []), ...(groups ?? []).flatMap((g) => g.options)];
  const cur = all.find((o) => o.value === value);
  return (
    <span className={`dx-fl${cur ? " on" : ""}`}>
      <span aria-hidden="true">{cur?.label ?? label}</span>
      {cur ? <button type="button" aria-label={`Retirer le filtre ${cur.label}`} onClick={() => onChange("")}>×</button> : <i aria-hidden="true">▾</i>}
      <select aria-label={label} value={cur?.value ?? ""} onChange={(e) => onChange(e.target.value)}>
        <option value="">{label} : tout</option>
        {options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        {groups?.map((g) => <optgroup key={g.label} label={g.label}>{g.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</optgroup>)}
      </select>
    </span>
  );
}

const TRI: Opt[] = [{ value: "", label: "Les plus grandes" }, { value: "hausses", label: "Hausses du jour" }, { value: "baisses", label: "Baisses du jour" }, { value: "nom", label: "De A à Z" }];
export const TAILLE: Opt[] = [{ value: "5", label: "Géantes" }, { value: "4", label: "Grandes" }, { value: "3", label: "Moyennes" }, { value: "2", label: "Petites" }, { value: "1", label: "Très petites" }];

export function CompanyFilters({ values, themes, sectors, regions, countries }: { values: Values; themes: Opt[]; sectors: string[]; regions: Opt[]; countries: Opt[] }) {
  const router = useRouter(), path = usePathname();
  const [wait, start] = useTransition();
  const go = (o: Values) => start(() => router.push(href(path, values, o), { scroll: false }));
  const tri = TRI.find((t) => t.value === (values.tri ?? "")) ?? TRI[0];
  return (
    <div className="dx-tools" aria-busy={wait}>
      <div className="dx-fls">
        <Pill label="Thème" value={values.theme} options={themes} onChange={(theme) => go({ theme })} />
        <Pill label="Secteur" value={values.secteur} options={sectors.map((s) => ({ value: s, label: s }))} onChange={(secteur) => go({ secteur })} />
        <Pill label="Pays" value={values.pays} groups={[{ label: "Régions", options: regions }, { label: "Pays", options: countries }]} onChange={(pays) => go({ pays })} />
        <Pill label="Taille" value={values.taille} options={TAILLE} onChange={(taille) => go({ taille })} />
      </div>
      <nav className="dx-seg" aria-label="Affichage">
        <button type="button" aria-pressed={values.vue !== "perf"} onClick={() => go({ vue: "" })}>Aperçu</button>
        <button type="button" aria-pressed={values.vue === "perf"} onClick={() => go({ vue: "perf" })}>Performance</button>
      </nav>
      <span className="dx-tri">
        <span aria-hidden="true">{tri.label}</span><i aria-hidden="true">▾</i>
        <select aria-label="Trier" value={tri.value} onChange={(e) => go({ tri: e.target.value })}>{TRI.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
      </span>
    </div>
  );
}
