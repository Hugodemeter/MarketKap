"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { TAILLE, type Opt } from "./CompanyFilters";
import { SearchBox } from "./SearchBox";

/** Barre de recherche de Découvrir : fixe au défilement, avec un bouton de filtres qui ouvre la liste des entreprises. */
export function DiscoverSearch({ themes, sectors, regions, countries }: { themes: Opt[]; sectors: string[]; regions: Opt[]; countries: Opt[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null), btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const out = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); btn.current?.focus(); } };
    document.addEventListener("pointerdown", out);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", out); document.removeEventListener("keydown", esc); };
  }, [open]);
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const p = new URLSearchParams([...new FormData(e.currentTarget)].filter(([, v]) => v) as [string, string][]).toString();
    router.push(`/explorer/entreprises${p ? `?${p}` : ""}`);
  };
  const options = (l: Opt[]) => l.map((o) => <option key={o.value} value={o.value}>{o.label}</option>);
  return (
    <div className="dx-find dx-bar" ref={box}>
      <SearchBox id="search-explorer" placeholder="Rechercher une action ou un ETF" />
      <button ref={btn} type="button" className="dx-fbtn" aria-label="Filtrer les entreprises" aria-expanded={open} aria-controls="dx-filters" onClick={() => setOpen((o) => !o)}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M3 6h18M6.5 12h11M10 18h4" /></svg>
      </button>
      {open && (
        <form id="dx-filters" className="dx-pop" onSubmit={submit}>
          <label>Thème<select name="theme"><option value="">Tous</option>{options(themes)}</select></label>
          <label>Secteur<select name="secteur"><option value="">Tous</option>{sectors.map((s) => <option key={s}>{s}</option>)}</select></label>
          <label>Pays<select name="pays"><option value="">Tous</option><optgroup label="Régions">{options(regions)}</optgroup><optgroup label="Pays">{options(countries)}</optgroup></select></label>
          <label>Taille<select name="taille"><option value="">Toutes</option>{options(TAILLE)}</select></label>
          <button type="submit">Voir les entreprises</button>
        </form>
      )}
    </div>
  );
}
