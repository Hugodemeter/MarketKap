"use client";
import { useState } from "react";
import { toneOf, type Tone } from "./logoTone";

const HUES = [78, 160, 200, 260, 320, 30, 0, 120];

/** Logo de l'entreprise ; à défaut (démo, image manquante), pastille avec les initiales. */
export function Logo({ symbol, name, src, size = 36 }: { symbol: string; name?: string; src?: string; size?: number }) {
  const [tone, setTone] = useState<Tone | "broken" | null>(null);
  const broken = tone === "broken" || tone === "empty";
  const style = { width: size, height: size, borderRadius: Math.round(size * 0.28), fontSize: Math.round(size * 0.36) };
  if (src && !broken) {
    // eslint-disable-next-line @next/next/no-img-element
    return (
      <img className="logo" src={src} alt="" crossOrigin="anonymous" loading="lazy"
        style={tone === "light" ? { ...style, background: "#161616", padding: Math.round(size * 0.12) } : style}
        onLoad={(e) => setTone(toneOf(e.currentTarget))}
        ref={(el) => { if (el && tone === null && el.complete && el.naturalWidth) setTone(toneOf(el)); }} onError={() => setTone("broken")} />
    );
  }
  const label = (name || symbol).replace(/[^\p{L}\p{N} ]/gu, "").split(/\s+/).filter(Boolean);
  const ini = (label.length > 1 ? label[0][0] + label[1][0] : (label[0] ?? symbol).slice(0, 2)).toUpperCase();
  let h = 0;
  for (const c of symbol) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const hue = HUES[h % HUES.length];
  return <span className="logo ini" aria-hidden="true" style={{ ...style, background: `hsl(${hue} 55% 30%)`, color: `hsl(${hue} 90% 85%)` }}>{ini}</span>;
}
