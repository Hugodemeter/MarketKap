"use client";
import { useState } from "react";
import { toneOf, type Tone } from "../logoTone";

/** Logo d'entreprise sur une pastille (sombre si le logo est blanc) ; initiales si l'image manque ou est vide. */
export function TileLogo({ src, label }: { src?: string; label: string }) {
  const [tone, setTone] = useState<Tone | "broken" | null>(null);
  if (src && tone !== "broken" && tone !== "empty") {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img className={`lh-tlogo${tone === "light" ? " dk" : ""}`} src={src} alt="" crossOrigin="anonymous" loading="lazy"
        onLoad={(e) => setTone(toneOf(e.currentTarget))}
        ref={(el) => { if (el && tone === null && el.complete && el.naturalWidth) setTone(toneOf(el)); }} onError={() => setTone("broken")} />
    );
  }
  return <span className="lh-tlogo ini">{label.slice(0, 2).toUpperCase()}</span>;
}
