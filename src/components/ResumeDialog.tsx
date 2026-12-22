"use client";
import { useRef, useState } from "react";
import { money, pct, tone } from "@/lib/format";
import type { PosRow } from "./Positions";
import { Logo } from "./Logo";
import { openModal } from "@/lib/modal";

type Line = { symbol: string; changePct: number | null; bench: { name: string; changePct: number } | null; sector: { name: string; changePct: number } | null; news: { title: string; source?: string; date: string }[]; why?: string };

const pts = (x: number) => `${Math.abs(x * 100).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} pt${Math.abs(x) >= 0.015 ? "s" : ""}`;

/** Lecture factuelle du mouvement : l'action contre son secteur (ou son marché), sans IA. */
function verdict(l: Line, day: number) {
  const ref = l.sector ?? l.bench;
  const refName = l.sector ? `son secteur (${l.sector.name.toLowerCase()} ${pct(l.sector.changePct, 1)})` : l.bench ? `le ${l.bench.name} (${pct(l.bench.changePct, 1)})` : null;
  if (Math.abs(day) < 0.005) return { tag: "Stable", own: false, text: refName ? `Quasi stable aujourd'hui. Pour comparaison, ${refName}.` : "Quasi stable aujourd'hui." };
  if (!ref) return { tag: day > 0 ? "En hausse" : "En baisse", own: false, text: "" };
  const gap = day - ref.changePct;
  if (Math.abs(gap) >= 0.015) {
    const news = l.news.length ? " L'actualité ci-dessous en donne probablement la raison." : " Aucune actualité marquante trouvée sur 48 h.";
    return { tag: "Mouvement propre", own: true, text: `${day > 0 ? "Monte" : "Baisse"} nettement ${gap > 0 ? "plus" : "moins"} que ${refName} : ${pts(gap)} d'écart, donc une nouvelle propre à l'entreprise.${news}` };
  }
  return { tag: l.sector ? "Suit son secteur" : "Suit le marché", own: false, text: `Bouge comme ${refName} : le mouvement vient surtout du marché, pas de l'entreprise.` };
}

/** Bouton « Résumé » de Mes positions : pourquoi chaque ligne monte ou baisse aujourd'hui, classé par impact en € sur le portefeuille. */
export function ResumeDialog({ rows, base }: { rows: PosRow[]; base: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [lines, setLines] = useState<Line[] | null>(null);
  const [err, setErr] = useState(false);
  const [ai, setAi] = useState(false);
  const open = () => {
    openModal(ref.current);
    setErr(false);
    fetch(`/api/resume?s=${encodeURIComponent(rows.map((r) => r.symbol).join(","))}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => { setLines(d.lines); setAi(!!d.ai); })
      .catch(() => setErr(true));
  };
  const totEur = rows.reduce((s, r) => s + (r.dayEur || 0), 0);
  const totPct = rows.reduce((s, r) => s + r.weight * (r.dayPct || 0), 0);
  const sorted = [...rows].sort((a, b) => Math.abs(b.dayEur) - Math.abs(a.dayEur));
  const best = sorted.find((r) => r.dayEur > 0), worst = sorted.find((r) => r.dayEur < 0);
  const eur = (v: number) => `${v >= 0 ? "+" : "−"}${money(Math.abs(v), base, 0)}`;
  const by = new Map((lines ?? []).map((l) => [l.symbol, l]));
  const mk = lines?.flatMap((l) => (l.bench ? [l.bench] : [])).filter((b, i, a) => a.findIndex((x) => x.name === b.name) === i) ?? [];

  return (
    <>
      <button type="button" className="mp-res" onClick={open}>Résumé</button>
      <dialog ref={ref} className="modal rs" aria-labelledby="rs-title" onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}>
        <div className="modal-in">
          <div className="phd"><h2 id="rs-title">Pourquoi ça bouge aujourd&apos;hui</h2><button type="button" className="x" onClick={() => ref.current?.close()} aria-label="Fermer">✕</button></div>
          <p className="rs-sum">Tes positions font <b className={tone(totPct)}>{pct(totPct, 2)} ({eur(totEur)})</b> sur la séance.
            {best && <> Le plus gros apport vient de <b>{best.name}</b> ({eur(best.dayEur)}).</>}
            {worst && <> <b>{worst.name}</b> pèse le plus ({eur(worst.dayEur)}).</>}
          </p>
          {mk.length > 0 && <p className="rs-mk">{mk.map((b) => <span key={b.name}>{b.name} <b className={tone(b.changePct)}>{pct(b.changePct, 1)}</b></span>)}</p>}
          {err && <p className="mute">Impossible de charger les explications pour le moment. Réessaie dans un instant.</p>}
          {!lines && !err && <p className="mute" aria-busy="true">Recherche des raisons du jour…</p>}
          {lines && sorted.map((r) => {
            const l = by.get(r.symbol);
            const v = l ? verdict(l, r.dayPct) : null;
            return (
              <div className="rs-row" key={r.symbol}>
                <div className="rs-nm"><Logo symbol={r.symbol} name={r.name} src={r.logo} size={28} /><span><b>{r.name}</b><small>{pct(r.weight, 0, false)} du portefeuille</small></span></div>
                <div className="rs-fig"><b className={tone(r.dayPct)}>{pct(r.dayPct, 2)}</b><small className={tone(r.dayEur)}>{eur(r.dayEur)}</small></div>
                {v && <div className="rs-why">
                  <span className={`rs-tag${v.own ? " k" : ""}`}>{v.tag}</span>
                  {l!.why ? <p className="rs-ai">{l!.why}</p> : v.text && <p>{v.text}</p>}
                  {!l!.why && l!.news.length > 0 && <ul>{l!.news.map((n) => <li key={n.title}>{n.title}<span>{[n.source, n.date.split("-").reverse().slice(0, 2).join("/")].filter(Boolean).join(" · ")}</span></li>)}</ul>}
                </div>}
              </div>
            );
          })}
          <p className="note">Classé par impact en euros. {ai ? "Raisons recherchées sur le web du jour, résumées par l'IA. " : ""}Comparaison avec le secteur (actions US) ou l&apos;indice de la place de cotation. Information, pas un conseil en investissement.</p>
        </div>
      </dialog>
    </>
  );
}
