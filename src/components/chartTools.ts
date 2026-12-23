import { useEffect, useRef, useState } from "react";

/** Taille réelle du cadre d'un graphique : dessiné en pixels écran, ses textes gardent la même taille sur téléphone et ordinateur. */
export function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

/** Pas « rond » (1, 2, 2,5, 5 × 10^n) pour couvrir un écart en n intervalles environ. */
export function niceStep(span: number, n = 4) {
  const raw = span / n, p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw * 0.999) ?? raw;
}
