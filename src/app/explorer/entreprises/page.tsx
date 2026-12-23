import Link from "next/link";
import { Suspense } from "react";
import { requireMember } from "@/lib/billing";
import { CompanyFilters, CompanySearch } from "@/components/CompanyFilters";
import { CompanyTable } from "@/components/CompanyTable";
import { companyPage, PAGE, RANKED, selectCompanies, type CompanyQuery } from "@/lib/companies";
import { isText, parseSort } from "@/lib/company-sort";
import { THEMES } from "@/lib/discover";
import { countryOptions, sectorOptions, type Company } from "@/lib/market/catalog";
import { REGIONS } from "@/lib/market/labels";

export const metadata = { title: "Toutes les entreprises" };
const KEYS = ["theme", "secteur", "pays", "taille", "tri", "q", "vue"] as const;

export default async function Entreprises({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireMember();
  const sp = await searchParams;
  const f = Object.fromEntries(KEYS.flatMap((k) => { const v = [sp[k]].flat()[0]; return v ? [[k, v]] : []; })) as CompanyQuery;
  const theme = THEMES.find((t) => t.key === f.theme);
  const list = selectCompanies(f);
  const query = new URLSearchParams(f as Record<string, string>).toString();
  const perf = f.vue === "perf", sort = parseSort(f.tri, perf);
  const ranked = !!sort && !isText(sort.col);
  const total = ranked ? Math.min(list.length, RANKED) : list.length;
  const n = list.length.toLocaleString("fr-FR");
  const [a, b] = theme?.title ?? ["Toutes les", "entreprises"];

  return (
    <div className="wrap dx dx-list">
      <header className="dx-hero">
        <Link href="/explorer" className="dx-bk">← Découvrir</Link>
        <div className="dx-tt"><h1>{a} <em className="dx-g">{b}</em></h1><p>{n} {list.length > 1 ? "entreprises" : "entreprise"}{f.q || f.secteur || f.pays || f.taille ? " dans ta sélection." : " en Europe, en Amérique, en Asie et ailleurs dans le monde."}</p></div>
        <div className="dx-find"><CompanySearch key={f.theme ?? ""} values={f} placeholder={theme ? "Rechercher dans ce thème" : "Nom ou symbole"} /></div>
      </header>
      <CompanyFilters values={f} themes={THEMES.map((t) => ({ value: t.key, label: t.name }))} sectors={sectorOptions()} regions={REGIONS.map((r) => ({ value: `r-${r.key}`, label: r.name }))} countries={countryOptions()} />
      {ranked && list.length > RANKED && <p className="mute sm dx-note">Classement des {RANKED.toLocaleString("fr-FR")} plus grandes entreprises de la sélection.{sort.col === "cours" ? " Cours comparés en dollars." : ""}</p>}
      {list.length === 0 ? <p className="dx-none">Aucune entreprise ne correspond. <Link href={theme ? `/explorer/entreprises?theme=${theme.key}` : "/explorer/entreprises"}>Effacer les filtres</Link></p> : (
        <Suspense key={query} fallback={<CompanyTable rows={sort ? [] : list.slice(0, PAGE)} total={total} size={PAGE} query={query} perf={perf} loading />}>
          <Rows f={f} list={list} total={total} query={query} />
        </Suspense>
      )}
    </div>
  );
}

async function Rows({ f, list, total, query }: { f: CompanyQuery; list: Company[]; total: number; query: string }) {
  return <CompanyTable rows={await companyPage(f, 0, list)} total={total} size={PAGE} query={query} perf={f.vue === "perf"} />;
}
