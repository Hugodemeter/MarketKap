"use client";
import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { SearchHit } from "@/lib/market/types";

/** Recherche d'action avec suggestions (combobox accessible au clavier). */
export function SearchBox({ onPick, onQuery, placeholder = "Rechercher une action", id }: { onPick?: (h: SearchHit) => void; onQuery?: (q: string) => void; placeholder?: string; id?: string }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [sel, setSel] = useState(0);
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false); // recherche terminée (pour afficher « aucun résultat »)
  const listId = useId();
  const ctrl = useRef<AbortController | null>(null);

  useEffect(() => {
    const s = q.trim();
    setHits([]); // jamais de suggestions périmées pendant la frappe
    setOpen(false);
    setDone(false);
    if (!s) return;
    const t = setTimeout(async () => {
      ctrl.current?.abort();
      ctrl.current = new AbortController();
      try {
        const r = await fetch(`/api/search?q=${encodeURIComponent(s)}`, { signal: ctrl.current.signal });
        setHits(r.ok ? await r.json() : []);
        setSel(0);
        setOpen(true);
        setDone(true);
      } catch {}
    }, 200);
    return () => clearTimeout(t);
  }, [q]);

  const pick = (h: SearchHit) => {
    setQ(onPick ? h.symbol : "");
    setOpen(false);
    if (onPick) onPick(h);
    else router.push(`/actions/${encodeURIComponent(h.symbol)}`);
  };

  return (
    <div className="srch">
      <input
        id={id}
        value={q}
        placeholder={placeholder}
        autoComplete="off"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={placeholder}
        onChange={(e) => { setQ(e.target.value); onQuery?.(e.target.value); }}
        onFocus={() => hits.length && setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(s + 1, hits.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
          else if (e.key === "Enter" && hits[sel]) { e.preventDefault(); pick(hits[sel]); }
          else if (e.key === "Escape") setOpen(false);
        }}
      />
      {open && done && hits.length === 0 && (
        <ul className="sug" id={listId} role="listbox"><li className="mute sm" style={{ padding: "10px 12px" }}>Aucune action trouvée pour « {q.trim()} ».</li></ul>
      )}
      {open && hits.length > 0 && (
        <ul className="sug" id={listId} role="listbox">
          {hits.map((h, i) => (
            <li key={h.symbol} role="option" aria-selected={i === sel}>
              <a href={`/actions/${encodeURIComponent(h.symbol)}`} onMouseDown={(e) => { e.preventDefault(); pick(h); }}>
                <b>{h.symbol}</b> <span className="mute">{h.name}</span> <span className="sm mute" style={{ marginLeft: "auto" }}>{h.exchange}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
