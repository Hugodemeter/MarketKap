"use client";
import { useEffect, useState } from "react";

const VARS = ["--ink", "--mute", "--line", "--panel", "--acc", "--up", "--dn", "--bar", "--vio", "--accl"] as const;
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
    // Relit les couleurs quand le thème change (bouton clair / sombre).
    const mo = new MutationObserver(read);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => mo.disconnect();
  }, []);
  return c;
}
