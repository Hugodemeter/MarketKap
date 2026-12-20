"use client";

export type Tone = "ok" | "light" | "empty";
const cache = new Map<string, Tone>();

/**
 * Analyse un logo chargé (CORS autorisé) : vide (aucun pixel visible) ou clair (blanc sur fond transparent),
 * pour l'afficher sur une pastille sombre ou retomber sur les initiales.
 */
export function toneOf(img: HTMLImageElement): Tone {
  const hit = cache.get(img.src);
  if (hit) return hit;
  let tone: Tone = "ok";
  try {
    const n = 32, c = document.createElement("canvas");
    c.width = c.height = n;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    if (ctx) {
      ctx.drawImage(img, 0, 0, n, n);
      const d = ctx.getImageData(0, 0, n, n).data;
      let vis = 0, lum = 0, opaque = 0;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] > 40) { vis++; lum += 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]; }
        if (d[i + 3] > 240) opaque++;
      }
      const total = n * n;
      if (vis < total * 0.02) tone = "empty";
      else if (lum / vis > 215 && opaque < total * 0.9) tone = "light";
    }
  } catch { /* image non lisible (CORS) : on la garde telle quelle */ }
  cache.set(img.src, tone);
  return tone;
}
