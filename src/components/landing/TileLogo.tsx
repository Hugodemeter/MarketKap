"use client";
import { useState } from "react";

/** Logo d'entreprise sur une pastille ; repli sur les initiales si l'image manque. */
export function TileLogo({ src, label, dark }: { src?: string; label: string; dark?: boolean }) {
  const [broken, setBroken] = useState(false);
  if (src && !broken) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img className={`lh-tlogo${dark ? " dk" : ""}`} src={src} alt="" loading="lazy" onError={() => setBroken(true)} />;
  }
  return <span className="lh-tlogo ini">{label.slice(0, 2).toUpperCase()}</span>;
}
