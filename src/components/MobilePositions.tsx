"use client";
import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { addTransaction, deletePosition, deleteTransaction, editPosition, type FormState } from "@/lib/actions";
import { money, num, pct, tone } from "@/lib/format";
import { Icon } from "./Icon";
import { Logo } from "./Logo";
import { closeToTop, openModal } from "@/lib/modal";

/** Ligne détenue dans un portefeuille précis : une même action peut être dans plusieurs portefeuilles. */
export type Holder = { id: string; name: string; quantity: number; avgCost: number };
export type MobileRow = { symbol: string; name: string; logo?: string; price: number; currency: string; /** Taux du jour vers la devise du portefeuille. */ rate: number; value: number; gain: number; gainPct: number | null; weight: number; holders: Holder[] };
export type MobileTx = { id: string; pf: string; type: string; symbol: string; name: string; date: string; quantity: number; price: number; currency: string; /** Prix dans la devise du portefeuille. */ eur: string };

type View = "menu" | "buy" | "sell" | "edit" | "remove";
const parse = (s: string) => Number(s.replace(/\s/g, "").replace(",", "."));
const show = (n: number, d = 4) => String(+n.toFixed(d)).replace(".", ",");
const qty = (n: number) => num(n, n % 1 ? Math.min(4, String(+n.toFixed(4)).split(".")[1]?.length ?? 0) : 0);
const shares = (n: number) => `${qty(n)} action${n >= 2 ? "s" : ""}`;
const day = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });

function Stepper({ value, set, max }: { value: string; set: (v: string) => void; max?: number }) {
  const n = parse(value) || 0;
  return (
    <div className="ms-stp">
      <button type="button" aria-label="Une action de moins" disabled={n <= 1} onClick={() => set(show(n - 1))}>−</button>
      <input aria-label="Nombre d'actions" inputMode="decimal" autoComplete="off" required value={value} onChange={(e) => set(e.target.value)} />
      {/* Saisie avec une virgule, envoi avec un point. */}
      <input type="hidden" name="quantity" value={n || ""} />
      <button type="button" aria-label="Une action de plus" disabled={max != null && n + 1 > max + 1e-9} onClick={() => set(show(n + 1))}>+</button>
    </div>
  );
}

/** « J'ai acheté » / « J'ai vendu » : au cours du jour par défaut, avec le résultat affiché avant d'enregistrer. */
function Trade({ row, base, h, sell, onSell, done }: { row: MobileRow; base: string; h: Holder; sell: boolean; onSell: (s: boolean) => void; done: () => void }) {
  const [q, setQ] = useState("1");
  const [p, setP] = useState(Number.isFinite(row.price) ? show(row.price, 2) : "");
  const [state, action, pending] = useActionState<FormState, FormData>(addTransaction, undefined);
  useEffect(() => { if (state?.ok) done(); }, [state, done]);
  const n = parse(q), price = parse(p);
  const valid = n > 0 && price > 0;
  const tooMany = sell && n > h.quantity + 1e-9;
  const after = sell ? h.quantity - n : h.quantity + n;
  return (
    <form action={action}>
      <div className="mh-tabs" role="tablist" aria-label="Opération">
        <button type="button" role="tab" aria-selected={!sell} onClick={() => onSell(false)}>J&apos;ai acheté</button>
        <button type="button" role="tab" aria-selected={sell} onClick={() => onSell(true)}>J&apos;ai vendu</button>
      </div>
      <input type="hidden" name="portfolioId" value={h.id} />
      <input type="hidden" name="symbol" value={row.symbol} />
      <input type="hidden" name="type" value={sell ? "sell" : "buy"} />
      <span className="ms-lb">Nombre d&apos;actions</span>
      <Stepper value={q} set={setQ} max={sell ? h.quantity : undefined} />
      <label className="ms-lb" htmlFor="ms-price">Prix par action ({row.currency})</label>
      <div className="ms-in"><input id="ms-price" inputMode="decimal" autoComplete="off" required value={p} onChange={(e) => setP(e.target.value)} />{Math.abs(price - row.price) < 0.006 && <small>Cours du jour</small>}</div>
      <input type="hidden" name="price" value={price || ""} />
      {tooMany ? <p className="ms-err" role="alert">Tu détiens {shares(h.quantity)} : tu ne peux pas en vendre plus.</p> : valid && (
        <div className="ms-ap" aria-live="polite">
          <p>Tu passes de {qty(h.quantity)} à<b>{shares(after)}</b></p>
          {sell ? <p>Gain sur cette vente<b className={tone(price / h.avgCost - 1)}>{(price - h.avgCost) * n >= 0 ? "+" : "−"}{money(Math.abs((price - h.avgCost) * n) * row.rate, base)}</b></p>
            : <p>Nouveau prix moyen<b>{money(((h.avgCost * h.quantity + price * n) / after) * row.rate, base)}</b></p>}
        </div>
      )}
      {state?.error && <p className="ms-err" role="alert">{state.error}</p>}
      <button className="ms-bt k" disabled={pending || !valid || tooMany}>{pending ? "Enregistrement…" : sell ? "Enregistrer la vente" : "Enregistrer l'achat"}</button>
    </form>
  );
}

function Fix({ row, h, done }: { row: MobileRow; h: Holder; done: () => void }) {
  const [q, setQ] = useState(show(h.quantity));
  const [p, setP] = useState(show(h.avgCost, 2));
  const [state, action, pending] = useActionState<FormState, FormData>(editPosition.bind(null, h.id, row.symbol), undefined);
  useEffect(() => { if (state?.ok) done(); }, [state, done]);
  return (
    <form action={action}>
      <span className="ms-lb">Nombre d&apos;actions</span>
      <Stepper value={q} set={setQ} />
      <label className="ms-lb" htmlFor="ms-avg">Prix d&apos;achat moyen ({row.currency})</label>
      <div className="ms-in"><input id="ms-avg" name="price" inputMode="decimal" autoComplete="off" required value={p} onChange={(e) => setP(e.target.value)} /></div>
      <p className="ms-nt">Pour réparer une erreur de saisie. Tes anciens achats et ventes de cette action seront remplacés par ces chiffres.</p>
      {state?.error && <p className="ms-err" role="alert">{state.error}</p>}
      <button className="ms-bt k" disabled={pending || !(parse(q) > 0) || !(parse(p) > 0)}>{pending ? "Enregistrement…" : "Enregistrer"}</button>
    </form>
  );
}

/** Onglet Positions sur téléphone : toucher une ligne ouvre un panneau pour acheter, vendre, corriger ou retirer. */
export function MobilePositions({ rows, base, where }: { rows: MobileRow[]; base: string; where?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [sym, setSym] = useState<string | null>(null);
  const [pf, setPf] = useState<string | null>(null);
  const [view, setView] = useState<View>("menu");
  const [pending, setPending] = useState(false);
  const row = rows.find((r) => r.symbol === sym);
  const h = row?.holders.find((x) => x.id === pf) ?? row?.holders[0];
  const [close] = useState(() => () => ref.current?.close());
  const [saved] = useState(() => () => closeToTop(ref.current));
  // Ligne disparue après une vente totale ou un retrait : le panneau se ferme.
  useEffect(() => { if (sym && !row) closeToTop(ref.current); }, [sym, row]);
  const open = (r: MobileRow) => { setSym(r.symbol); setPf(null); setView("menu"); openModal(ref.current); };
  const remove = async () => {
    if (!row || !h) return;
    setPending(true);
    try { await deletePosition(h.id, row.symbol); saved(); } finally { setPending(false); }
  };
  const title = view === "edit" ? "Corriger ma position" : view === "remove" ? `Retirer ${row?.name} ?` : row?.name;
  return (
    <>
      {rows.length ? (
        <div className="mh-list">
          {rows.map((r) => (
            <button type="button" className="mh-ps" key={r.symbol} onClick={() => open(r)} aria-haspopup="dialog">
              <Logo symbol={r.symbol} name={r.name} src={r.logo} size={38} />
              <span className="mh-n"><b>{r.name}</b><small>{pct(r.weight, 0, false)} du portefeuille</small></span>
              <span className="mh-v"><b>{money(r.value, base, 0)}</b><small className={tone(r.gainPct)}>{pct(r.gainPct, 0)}</small></span>
            </button>
          ))}
        </div>
      ) : <p className="mh-empty">Tes actions apparaîtront ici. Touche + en haut pour ajouter la première.</p>}
      <dialog ref={ref} className="modal ms" aria-label={title || "Position"} onClose={() => setSym(null)} onClick={(e) => { if (e.target === ref.current) close(); }}>
        <div className="modal-in">
          <button type="button" className="ms-grip" onClick={close} aria-label="Fermer" />
          {row && h && (<>
            {view === "menu" ? (
              <div className="ms-hd">
                <Logo symbol={row.symbol} name={row.name} src={row.logo} size={46} />
                <span className="mh-n"><b>{row.name}</b><small>{row.symbol.split(".")[0]} · {money(row.price * row.rate, base)}</small></span>
                <span className="mh-v"><b>{money(row.value, base, 0)}</b><small className={tone(row.gainPct)}>{row.gain >= 0 ? "+" : "−"}{money(Math.abs(row.gain), base, 0)} ({pct(row.gainPct, 0)})</small></span>
              </div>
            ) : (
              <div className="ms-ttl"><Logo symbol={row.symbol} name={row.name} src={row.logo} size={36} /><h2>{title}</h2><button type="button" onClick={() => setView("menu")}>Retour</button></div>
            )}
            {row.holders.length > 1 && (
              <label className="ms-sel">Portefeuille<select value={h.id} onChange={(e) => setPf(e.target.value)}>{row.holders.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
            )}
            {where && row.holders.length === 1 && <p className="ms-in1">Dans le portefeuille <b>{h.name}</b></p>}
            {view === "menu" && (<>
              <div className="ms-g3">
                <div><small>Actions</small><b>{qty(h.quantity)}</b></div>
                <div><small>Prix moyen</small><b>{money(h.avgCost * row.rate, base)}</b></div>
                <div><small>Poids</small><b>{pct(row.weight, 0, false)}</b></div>
              </div>
              <div className="ms-b2"><button type="button" className="ms-bt k" onClick={() => setView("buy")}>J&apos;ai acheté</button><button type="button" className="ms-bt" onClick={() => setView("sell")}>J&apos;ai vendu</button></div>
              <button type="button" className="ms-ln" onClick={() => setView("edit")}><Icon name="pen" size={21} /><span>Corriger ma position</span><Icon name="right" size={17} /></button>
              <Link className="ms-ln" href={`/actions/${encodeURIComponent(row.symbol)}`}><Icon name="chart" size={21} /><span>Voir la fiche de l&apos;action</span><Icon name="right" size={17} /></Link>
              <button type="button" className="ms-ln red" onClick={() => setView("remove")}><Icon name="trash" size={21} /><span>Retirer du portefeuille</span></button>
            </>)}
            {(view === "buy" || view === "sell") && <Trade key={h.id} row={row} base={base} h={h} sell={view === "sell"} onSell={(s) => setView(s ? "sell" : "buy")} done={saved} />}
            {view === "edit" && <Fix key={h.id} row={row} h={h} done={saved} />}
            {view === "remove" && (<>
              <p className="ms-nt big">{h.quantity >= 2 ? `Tes ${shares(h.quantity)} et leur historique seront effacés` : "Cette position et son historique seront effacés"} de ton portefeuille. Si tu as vendu, choisis plutôt «&nbsp;J&apos;ai vendu&nbsp;».</p>
              <button type="button" className="ms-bt r" disabled={pending} onClick={remove}>{pending ? "Retrait…" : "Retirer"}</button>
              <button type="button" className="ms-bt" onClick={() => setView("menu")}>Annuler</button>
            </>)}
          </>)}
        </div>
      </dialog>
    </>
  );
}

/** Historique des achats et ventes : les 5 derniers, puis tout. Toucher une ligne permet de la supprimer. */
export function MobileTxs({ txs }: { txs: MobileTx[] }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [all, setAll] = useState(false);
  const [id, setId] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const t = txs.find((x) => x.id === id);
  const close = () => ref.current?.close();
  const label = (x: MobileTx) => (x.type === "buy" ? "Achat" : "Vente");
  const remove = async () => {
    if (!t) return;
    setPending(true);
    try { await deleteTransaction(t.pf, t.id); closeToTop(ref.current); } finally { setPending(false); }
  };
  return (
    <>
      <div className="mh-h"><h2>Mes achats et ventes</h2>{txs.length > 5 && <button type="button" onClick={() => setAll(!all)}>{all ? "Réduire" : "Tout voir"}</button>}</div>
      {txs.length ? (all ? txs : txs.slice(0, 5)).map((x) => (
        <button type="button" className="mh-tx" key={x.id} aria-haspopup="dialog" onClick={() => { setId(x.id); openModal(ref.current); }}>
          <span>{label(x)}</span><b>{x.name}</b><small>{day(x.date)}</small><em>{x.type === "buy" ? "+" : "−"}{qty(x.quantity)}</em>
        </button>
      )) : <p className="mh-empty">Aucun achat ni vente pour l&apos;instant.</p>}
      <dialog ref={ref} className="modal ms" aria-label="Détail de l'opération" onClose={() => setId(null)} onClick={(e) => { if (e.target === ref.current) close(); }}>
        <div className="modal-in">
          <button type="button" className="ms-grip" onClick={close} aria-label="Fermer" />
          {t && (<>
            <h2>{label(t)} · {t.name}</h2>
            <p className="ms-nt big">{shares(t.quantity)} à {t.eur === "—" ? money(t.price, t.currency) : t.currency === "EUR" ? t.eur : `${t.eur} (${money(t.price, t.currency)})`}, le {day(t.date)}.</p>
            <button type="button" className="ms-bt r" disabled={pending} onClick={remove}>{pending ? "Suppression…" : "Supprimer cette opération"}</button>
            <button type="button" className="ms-bt" onClick={close}>Annuler</button>
          </>)}
        </div>
      </dialog>
    </>
  );
}
