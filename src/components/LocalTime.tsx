"use client";
import { useEffect, useState } from "react";

/** Heure (aujourd'hui) ou date courte, dans le fuseau de l'appareil du lecteur. */
export function LocalTime({ iso }: { iso: string }) {
  const [s, setS] = useState("");
  useEffect(() => {
    const d = new Date(iso);
    setS(d.toDateString() === new Date().toDateString()
      ? d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })
      : d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" }));
  }, [iso]);
  return <time dateTime={iso}>{s}</time>;
}
