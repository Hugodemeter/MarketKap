"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Logo } from "./Logo";
import { Icon } from "./Icon";
import { money } from "@/lib/format";
import {
  CAT_FIELDS, COLUMNS, FIELD, FREE, GROUPS, NUM_FIELDS, PRESETS, countryFr, fmtValue, inputSuffix, toInput, toInternal,
  type CatKey, type Cond, type Filter, type Query, type Result,
} from "@/lib/screener/fields";

/* ---------- Brouillon du formulaire (saisie en texte, convertie en filtre) ---------- */

type Draft = { id: number; field: string; min: string; max: string; values: string[] };
let uid = 1;
const isCat = (f: string): f is CatKey => CAT_FIELDS.some((c) => c.key === f);
const blank = (field = "roic"): Draft => ({ id: uid++, field, min: "", max: "", values: [] });
const parse = (s: string) => { const v = Number(s.replace(/\s/g, "").replace(",", ".")); return s.trim() !== "" && Number.isFinite(v) ? v : null; };
const show = (v: number) => String(v).replace(".", ",");

function toFilter(groups: Draft[][]): Cond[][] {
  return groups.map((g) => g.flatMap((d): Cond[] => {
    if (isCat(d.field)) return d.values.length ? [{ kind: "cat", field: d.field, values: d.values }] : [];
    const f = FIELD[d.field];
    const min = parse(d.min), max = parse(d.max);
    if (!f || (min == null && max == null)) return [];
    return [{ kind: "num", field: d.field, min: min == null ? null : toInternal(min, f.unit), max: max == null ? null : toInternal(max, f.unit) }];
  })).filter((g) => g.length);
}
function fromFilter(f: Filter): Draft[][] {
  const gs = f.groups.map((g) => g.map((c): Draft => c.kind === "cat"
    ? { id: uid++, field: c.field, min: "", max: "", values: c.values }
    : { id: uid++, field: c.field, min: c.min != null ? show(toInput(c.min, FIELD[c.field].unit)) : "", max: c.max != null ? show(toInput(c.max, FIELD[c.field].unit)) : "", values: [] }));
  return gs.length ? gs : [[]];
}

/** Résumé lisible d'un filtre (historique, screeners sauvegardés). */
function describe(f: Filter) {
  const one = (c: Cond) => {
    if (c.kind === "cat") return `${CAT_FIELDS.find((x) => x.key === c.field)?.label} : ${c.values.slice(0, 2).map((v) => (c.field === "country" ? countryFr(v) : v)).join(", ")}${c.values.length > 2 ? "…" : ""}`;
    const fl = FIELD[c.field];
    if (!fl) return "";
    const b = (v: number) => fmtValue(v, fl.unit);
    return c.min != null && c.max != null ? `${fl.short} ${b(c.min)} à ${b(c.max)}` : c.min != null ? `${fl.short} > ${b(c.min)}` : `${fl.short} < ${b(c.max!)}`;
  };
  return f.groups.map((g) => g.map(one).join(" · ")).join("  ou  ") || "Sans filtre";
}

const dateFr = (iso: string | null, withTime = false) => (iso ? new Date(iso).toLocaleDateString("fr-FR", withTime ? { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" } : { day: "numeric", month: "short", year: "numeric" }) : "—");

/* ---------- Sélecteur à choix multiples (pays, secteur…) ---------- */

function MultiPick({ field, options, values, onChange }: { field: CatKey; options: string[]; values: string[]; onChange: (v: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const label = (v: string) => (field === "country" ? countryFr(v) : v);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);
  const shown = options.filter((o) => label(o).toLowerCase().includes(q.toLowerCase())).slice(0, 200);
  return (
    <div className="scr-mp" ref={ref}>
      <button type="button" className="scr-mp-btn" aria-expanded={open} onClick={() => setOpen(!open)}>
        {values.length ? `${values.slice(0, 2).map(label).join(", ")}${values.length > 2 ? ` +${values.length - 2}` : ""}` : <span className="mute">Choisir…</span>}
      </button>
      {open && (
        <div className="scr-mp-pop" role="listbox" aria-multiselectable="true">
          <input autoFocus placeholder="Rechercher" value={q} onChange={(e) => setQ(e.target.value)} />
          <ul>
            {shown.map((o) => {
              const on = values.includes(o);
              return (
                <li key={o}>
                  <label><input type="checkbox" checked={on} onChange={() => onChange(on ? values.filter((x) => x !== o) : [...values, o])} /> {label(o)}</label>
                </li>
              );
            })}
            {!shown.length && <li className="mute sm">Aucune valeur</li>}
          </ul>
          {values.length > 0 && <button type="button" className="scr-link" onClick={() => onChange([])}>Tout effacer</button>}
        </div>
      )}
    </div>
  );
}

/* ---------- Page ---------- */

type Saved = { id: string; name: string; filter: Filter; updatedAt: string };
type Hist = { id: string; filter: Filter; total: number; createdAt: string };

export function Screener({ initial, options, premium, advisor }: { initial: Result | null; options: Record<string, string[]>; premium: boolean; advisor: boolean }) {
  const [groups, setGroups] = useState<Draft[][]>([[]]);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("mcap");
  const [dir, setDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [res, setRes] = useState<Result | null>(initial);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(initial ? null : "Le screener est momentanément indisponible.");
  const [notice, setNotice] = useState<string | null>(null);
  const [saved, setSaved] = useState<Saved[]>([]);
  const [hist, setHist] = useState<Hist[]>([]);
  const [panel, setPanel] = useState<"none" | "library" | "save">("none");
  const [name, setName] = useState("");
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [fill, setFill] = useState<{ running: boolean; msg: string }>({ running: false, msg: "" });
  const abort = useRef<AbortController | null>(null);
  const first = useRef(true);
  const stopFill = useRef(false);

  const filter = useMemo<Filter>(() => ({ groups: toFilter(groups), ...(q.trim() ? { q: q.trim() } : {}) }), [groups, q]);
  const query = useMemo<Query>(() => ({ ...filter, sort, dir, page }), [filter, sort, dir, page]);
  const nConds = groups.reduce((s, g) => s + g.length, 0);
  const canAdd = premium || nConds < FREE.maxConds;

  const run = useCallback(async (qq: Query) => {
    abort.current?.abort();
    const ctl = (abort.current = new AbortController());
    setLoading(true);
    try {
      const r = await fetch("/api/screener", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(qq), signal: ctl.signal });
      const j = await r.json();
      if (!r.ok) throw new Error(j?.error ?? "Erreur");
      setRes(j);
      setError(null);
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError((e as Error).message || "Le screener est momentanément indisponible.");
    } finally {
      if (abort.current === ctl) setLoading(false);
    }
  }, []);

  // Relance la recherche quand le filtre, le tri ou la page changent (avec un court délai pendant la saisie).
  const key = JSON.stringify(query);
  useEffect(() => {
    if (first.current) { first.current = false; if (initial) return; }
    const t = setTimeout(() => run(query), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, run]);

  const loadLibrary = useCallback(async () => {
    if (!premium) return;
    const r = await fetch("/api/screener/saved").catch(() => null);
    if (r?.ok) { const j = await r.json(); setSaved(j.saved); setHist(j.history); }
  }, [premium]);
  useEffect(() => { loadLibrary(); }, [loadLibrary]);

  const edit = (gi: number, id: number, patch: Partial<Draft>) => { setPage(1); setGroups((gs) => gs.map((g, i) => (i !== gi ? g : g.map((d) => (d.id === id ? { ...d, ...patch } : d))))); };
  const addCond = (gi: number) => { if (!canAdd) return; setGroups((gs) => gs.map((g, i) => (i === gi ? [...g, blank(nextField(g))] : g))); };
  const removeCond = (gi: number, id: number) => { setPage(1); setGroups((gs) => { const n = gs.map((g, i) => (i === gi ? g.filter((d) => d.id !== id) : g)); const k = n.filter((g, i) => g.length || i === 0); return k.length ? k : [[]]; }); };
  const nextField = (g: Draft[]) => NUM_FIELDS.find((f) => f.available !== false && !g.some((d) => d.field === f.key))?.key ?? "roic";
  const apply = (f: Filter, id: string | null = null, label?: string) => {
    let gs = fromFilter(f);
    if (!premium) {
      let left = FREE.maxConds;
      const trimmed = [gs.flat().filter(() => left-- > 0)];
      if (gs.flat().length > FREE.maxConds || gs.length > 1) setNotice(`Version gratuite : seuls les ${FREE.maxConds} premiers filtres sont appliqués.`);
      else setNotice(null);
      gs = trimmed;
    } else setNotice(null);
    setGroups(gs.length ? gs : [[]]);
    setQ(f.q ?? "");
    setPage(1);
    setCurrentId(id);
    if (label) setName(label);
    setPanel("none");
  };
  const reset = () => { setGroups([[]]); setQ(""); setPage(1); setCurrentId(null); setName(""); setNotice(null); };
  const toggleSort = (k: string) => { setPage(1); if (sort === k) setDir(dir === "desc" ? "asc" : "desc"); else { setSort(k); setDir(k === "name" ? "asc" : "desc"); } };

  async function save(asNew: boolean) {
    const r = await fetch("/api/screener/saved", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, filter, id: asNew ? undefined : currentId ?? undefined }) });
    const j = await r.json().catch(() => null);
    if (!r.ok) { setNotice(j?.error ?? "Enregistrement impossible."); return; }
    setCurrentId(j.id);
    setPanel("none");
    setNotice(`Screener « ${j.name} » enregistré.`);
    loadLibrary();
  }
  async function remove(id: string) {
    await fetch(`/api/screener/saved?id=${id}`, { method: "DELETE" }).catch(() => null);
    if (currentId === id) setCurrentId(null);
    loadLibrary();
  }
  async function startFill() {
    stopFill.current = false;
    setFill({ running: true, msg: "Analyse des comptes en cours…" });
    for (let i = 0; i < 200 && !stopFill.current; i++) {
      const r = await fetch("/api/screener/refresh", { method: "POST" }).catch(() => null);
      const j = r?.ok ? await r.json() : null;
      if (!j) { setFill({ running: false, msg: "Interruption : réessayez dans un instant." }); return; }
      setFill({ running: true, msg: `${j.fundamentals} comptes et ${j.prices} cours mis à jour sur ce lot, ${j.remaining} restants.` });
      run(query);
      if (!j.remaining) break;
    }
    setFill({ running: false, msg: stopFill.current ? "Remplissage mis en pause." : "Données à jour." });
  }

  const cov = res?.coverage;
  const filtered = filter.groups.flat().filter((c): c is Extract<Cond, { kind: "num" }> => c.kind === "num").map((c) => c.field);
  const cols = [...COLUMNS, ...[...new Set(filtered)].filter((k) => !(COLUMNS as readonly string[]).includes(k)).slice(0, 4)];
  const pages = res ? Math.max(1, Math.ceil(Math.min(res.total, premium ? Infinity : FREE.maxRows) / res.pageSize)) : 1;
  const from = res && res.total ? (res.page - 1) * res.pageSize + 1 : 0;
  const to = res ? Math.min(res.total, from + res.rows.length - 1) : 0;

  return (
    <>
      <header className="scr-hd">
        <div>
          <h2 className="scr-title">Filtrer les actions</h2>
          <p className="scr-sub">
            {cov ? <>{cov.done.toLocaleString("fr-FR")} actions analysées sur {cov.universe.toLocaleString("fr-FR")}{cov.pricesAt && <> · cours du {dateFr(cov.pricesAt, true)}</>}{cov.fundamentalsAt && <> · comptes recalculés le {dateFr(cov.fundamentalsAt)}</>}</> : "Recherche d'actions par critères financiers"}
          </p>
        </div>
        <div className="scr-tools">
          {premium ? (
            <>
              <button type="button" className="pill-btn" aria-expanded={panel === "library"} onClick={() => setPanel(panel === "library" ? "none" : "library")}>Mes screeners{saved.length ? ` · ${saved.length}` : ""}</button>
              <button type="button" className="pill-btn" disabled={!filter.groups.length} onClick={() => setPanel(panel === "save" ? "none" : "save")}>Enregistrer</button>
              <form method="post" action="/api/screener/export">
                <input type="hidden" name="q" value={JSON.stringify(query)} />
                <button type="submit" className="pill-btn dark" disabled={!res?.total}>Exporter CSV</button>
              </form>
            </>
          ) : (
            <Link className="pill-btn dark" href="/abonnement">Débloquer tous les filtres</Link>
          )}
        </div>
      </header>

      {panel === "save" && premium && (
        <form className="scr-pop" onSubmit={(e) => { e.preventDefault(); save(!currentId); }}>
          <label className="sm mute" htmlFor="scr-name">Nom du screener</label>
          <div className="scr-pop-row">
            <input id="scr-name" autoFocus maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex. Qualité européenne" />
            {currentId ? <><button type="button" className="pill-btn" onClick={() => save(false)}>Mettre à jour</button><button type="button" className="pill-btn dark" onClick={() => save(true)}>Nouveau</button></> : <button type="submit" className="pill-btn dark" disabled={!name.trim()}>Enregistrer</button>}
          </div>
        </form>
      )}

      {panel === "library" && premium && (
        <div className="scr-pop scr-lib">
          <section>
            <h3>Mes screeners</h3>
            {saved.length ? (
              <ul>{saved.map((s) => (
                <li key={s.id}>
                  <button type="button" className="scr-lib-item" onClick={() => apply(s.filter, s.id, s.name)}><b>{s.name}</b><small>{describe(s.filter)}</small></button>
                  <button type="button" className="scr-x" aria-label={`Supprimer ${s.name}`} onClick={() => remove(s.id)}><Icon name="trash" size={16} /></button>
                </li>
              ))}</ul>
            ) : <p className="mute sm">Aucun screener enregistré. Composez vos filtres puis « Enregistrer ».</p>}
          </section>
          <section>
            <h3>Recherches récentes</h3>
            {hist.length ? (
              <ul>{hist.map((h) => (
                <li key={h.id}><button type="button" className="scr-lib-item" onClick={() => apply(h.filter)}><b>{describe(h.filter)}</b><small>{h.total.toLocaleString("fr-FR")} résultats · {dateFr(h.createdAt, true)}</small></button></li>
              ))}</ul>
            ) : <p className="mute sm">Vos dernières recherches apparaîtront ici.</p>}
          </section>
        </div>
      )}

      <nav className="scr-presets" aria-label="Screeners prêts à l'emploi">
        {PRESETS.map((p) => <button key={p.key} type="button" title={p.desc} onClick={() => apply(p.filter, null)}>{p.name}</button>)}
      </nav>

      <section className="scr-builder" aria-label="Filtres">
        {groups.map((g, gi) => (
          <div key={gi} className="scr-group">
            {gi > 0 && <span className="scr-or">OU</span>}
            <div className="scr-ghd">
              <span>{groups.length > 1 ? `Groupe ${gi + 1} · toutes ces conditions` : "Toutes ces conditions"}</span>
              {groups.length > 1 && <button type="button" className="scr-link" onClick={() => { setPage(1); setGroups((gs) => gs.filter((_, i) => i !== gi)); }}>Retirer le groupe</button>}
            </div>
            {g.map((d) => {
              const f = FIELD[d.field];
              return (
                <div key={d.id} className="scr-cond">
                  <select aria-label="Critère" value={d.field} onChange={(e) => edit(gi, d.id, { field: e.target.value, min: "", max: "", values: [] })}>
                    {GROUPS.map((gr) => (
                      <optgroup key={gr.key} label={gr.label}>
                        {NUM_FIELDS.filter((x) => x.group === gr.key).map((x) => <option key={x.key} value={x.key} disabled={x.available === false}>{x.label}{x.available === false ? " (indisponible)" : ""}</option>)}
                        {gr.key === "market" && CAT_FIELDS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
                      </optgroup>
                    ))}
                  </select>
                  {isCat(d.field) ? (
                    <MultiPick field={d.field} options={options[d.field] ?? []} values={d.values} onChange={(v) => edit(gi, d.id, { values: v })} />
                  ) : (
                    <div className="scr-range" title={f?.help}>
                      <label><span>min</span><input inputMode="decimal" value={d.min} onChange={(e) => edit(gi, d.id, { min: e.target.value })} placeholder="—" /><em>{f && inputSuffix(f.unit)}</em></label>
                      <label><span>max</span><input inputMode="decimal" value={d.max} onChange={(e) => edit(gi, d.id, { max: e.target.value })} placeholder="—" /><em>{f && inputSuffix(f.unit)}</em></label>
                    </div>
                  )}
                  <button type="button" className="scr-x" aria-label="Retirer ce filtre" onClick={() => removeCond(gi, d.id)}>×</button>
                </div>
              );
            })}
            <button type="button" className="scr-add" disabled={!canAdd} onClick={() => addCond(gi)}><Icon name="plus" size={15} /> Ajouter un filtre</button>
          </div>
        ))}
        <div className="scr-bfoot">
          {premium ? (
            <button type="button" className="scr-link" disabled={!groups.at(-1)?.length} onClick={() => setGroups((gs) => [...gs, [blank()]])}>+ Ajouter un groupe « OU »</button>
          ) : (
            <span className="scr-lock"><span className="plock-tag">PREMIUM</span> Filtres illimités, combinaisons ET / OU, sauvegarde et export CSV. <Link href="/abonnement">Débloquer</Link></span>
          )}
          {(nConds > 0 || q) && <button type="button" className="scr-link" onClick={reset}>Réinitialiser</button>}
        </div>
      </section>

      {notice && <p className="scr-notice" role="status">{notice}</p>}

      <div className="scr-bar">
        <div className="scr-search"><Icon name="search" size={16} /><input aria-label="Rechercher une entreprise" placeholder="Filtrer par nom ou ticker" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></div>
        <span className="scr-count" aria-live="polite">{loading ? "Recherche…" : res ? `${res.total.toLocaleString("fr-FR")} résultat${res.total > 1 ? "s" : ""}` : ""}</span>
      </div>

      {advisor && cov && cov.done < cov.universe && (
        <div className="scr-fill">
          <span>{fill.msg || `${(cov.universe - cov.done).toLocaleString("fr-FR")} actions restent à analyser. Le remplissage automatique tourne chaque nuit ; vous pouvez l'accélérer tant que cette page reste ouverte.`}</span>
          {fill.running ? <button type="button" className="pill-btn" onClick={() => { stopFill.current = true; }}>Pause</button> : <button type="button" className="pill-btn dark" onClick={startFill}>Remplir maintenant</button>}
        </div>
      )}

      {error ? (
        <div className="scr-empty"><b>{error}</b><button type="button" className="pill-btn" onClick={() => run(query)}>Réessayer</button></div>
      ) : cov && cov.done === 0 ? (
        <div className="scr-empty"><b>Le screener se prépare</b><p>Les comptes de {cov.universe.toLocaleString("fr-FR")} actions sont en cours d&apos;analyse. Les premiers résultats apparaissent au fil du calcul.</p></div>
      ) : (
        <div className={`scr-wrap${loading ? " is-loading" : ""}`} aria-busy={loading}>
          <table className="scr-t">
            <thead>
              <tr>
                <th scope="col" className="scr-name"><button type="button" onClick={() => toggleSort("name")} aria-sort={sort === "name" ? (dir === "asc" ? "ascending" : "descending") : "none"}>Entreprise{sort === "name" && <i>{dir === "asc" ? "↑" : "↓"}</i>}</button></th>
                <th scope="col">Cours</th>
                {cols.map((k) => (
                  <th key={k} scope="col" title={FIELD[k].help}>
                    <button type="button" onClick={() => toggleSort(k)} aria-sort={sort === k ? (dir === "asc" ? "ascending" : "descending") : "none"}>{FIELD[k].short}{sort === k && <i>{dir === "asc" ? "↑" : "↓"}</i>}</button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {res?.rows.map((r) => (
                <tr key={r.symbol}>
                  <th scope="row" className="scr-name">
                    <Link href={`/actions/${encodeURIComponent(r.symbol)}`}>
                      <Logo symbol={r.symbol} name={r.name} src={r.logo} size={28} />
                      <span><b>{r.name}</b><small>{r.symbol.replace(/\.US$/, "")}{r.country ? ` · ${countryFr(r.country)}` : ""}</small></span>
                    </Link>
                  </th>
                  <td title={r.finEnd ? `Derniers comptes au ${dateFr(r.finEnd)}` : undefined}>
                    {r.price != null ? money(r.price, r.currency) : "—"}
                    {r.changePct != null && <small className={r.changePct > 0.0005 ? "up" : r.changePct < -0.0005 ? "dn" : ""}>{r.changePct > 0 ? "+" : ""}{(r.changePct * 100).toFixed(2).replace(".", ",")} %</small>}
                  </td>
                  {cols.map((k) => {
                    const v = r.values[k];
                    return <td key={k} className={FIELD[k].unit === "pct" && v != null && v < 0 ? "neg" : undefined}>{fmtValue(v, FIELD[k].unit)}</td>;
                  })}
                </tr>
              ))}
              {res && !res.rows.length && !loading && (
                <tr><td colSpan={cols.length + 2} className="scr-none">Aucune action ne remplit toutes ces conditions. Élargissez un seuil ou retirez un filtre.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {res && res.total > 0 && (
        <div className="scr-pager">
          <span className="mute sm">{from.toLocaleString("fr-FR")}–{to.toLocaleString("fr-FR")} sur {res.total.toLocaleString("fr-FR")}</span>
          {premium ? (
            <span className="scr-pg">
              <button type="button" disabled={page <= 1 || loading} onClick={() => setPage(page - 1)} aria-label="Page précédente">‹</button>
              <span className="sm">Page {page} / {pages}</span>
              <button type="button" disabled={page >= pages || loading} onClick={() => setPage(page + 1)} aria-label="Page suivante">›</button>
            </span>
          ) : res.limited ? <span className="sm"><span className="plock-tag">PREMIUM</span> Les {FREE.maxRows} premiers résultats sont affichés. <Link href="/abonnement">Voir les {res.total.toLocaleString("fr-FR")}</Link></span> : null}
        </div>
      )}

      <p className="note">
        Données publiques : comptes SEC (États-Unis) et Yahoo Finance (autres pays, environ 4 ans d&apos;historique), mêmes définitions que l&apos;onglet Ratios des fiches.
        Flux sur les 12 derniers mois, dernier bilan publié ; capitalisation, trésorerie et FCF convertis en euros au taux du jour. Une donnée manquante reste vide et ne passe aucun filtre.
        Le PER prévisionnel nécessite des estimations d&apos;analystes, indisponibles en source gratuite. Outil d&apos;analyse, pas un conseil en investissement.
      </p>
    </>
  );
}
