"use client";
import { useEffect, useState } from "react";

const VARS = ["--ink", "--mute", "--line", "--panel", "--acc", "--up", "--dn", "--bar"] as const;
export type ThemeColors = Record<(typeof VARS)[number], string>;

/** Couleurs du thème résolues en rgb() : la bibliothèque de graphiques ne lit pas les variables CSS. */
export function useThemeColors(): ThemeColors | null {
  const [c, setC] = useState<ThemeColors | null>(null);
  useEffect(() => {
    const read = () => {
      const el = document.createElement("i");
      document.body.append(el);
      const out = {} as ThemeColors;
      for (const v of VARS) { el.style.color = `var(${v})`; out[v] = getComputedStyle(el).color; }
      el.remove();
      setC(out);
    };
    read();
    const mq = matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", read);
    return () => mq.removeEventListener("change", read);
  }, []);
  return c;
}
