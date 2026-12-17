"use client";
import { useEffect, useRef, useState } from "react";
import { DIAL_CODES, splitPhone } from "@/lib/phone";

/** Téléphone obligatoire : choix du pays (indicatif) puis numéro. Les valeurs restent affichées après une erreur. */
export function PhoneField({ initial, id = "au-phone" }: { initial?: string | null; id?: string }) {
  const start = splitPhone(initial);
  const [iso, setIso] = useState(start.iso);
  const [num, setNum] = useState(start.number);
  // React remet le formulaire à zéro après l'envoi : on remet le pays choisi dans la liste (le numéro, contrôlé, reste).
  const sel = useRef<HTMLSelectElement>(null);
  useEffect(() => {
    const form = sel.current?.form;
    if (!form) return;
    const fix = () => setTimeout(() => { if (sel.current) sel.current.value = isoRef.current; }, 0);
    form.addEventListener("reset", fix);
    return () => form.removeEventListener("reset", fix);
  }, []);
  const isoRef = useRef(iso);
  isoRef.current = iso;
  return (
    <label className="field" htmlFor={id}>Téléphone
      <span className="phone-in">
        <select ref={sel} name="phoneCountry" aria-label="Pays (indicatif)" value={iso} onChange={(e) => setIso(e.target.value)}>
          {DIAL_CODES.map((d) => <option key={d.iso} value={d.iso}>{d.name} (+{d.code})</option>)}
        </select>
        <input id={id} name="phone" type="tel" inputMode="tel" autoComplete="tel-national" placeholder="6 12 34 56 78" maxLength={20} required value={num} onChange={(e) => setNum(e.target.value)} />
      </span>
    </label>
  );
}
