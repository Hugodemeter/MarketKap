"use client";
import Link from "next/link";
import { useState } from "react";
import { money, pct } from "@/lib/format";
import { Logo } from "./Logo";

type Q = { symbol: string; name: string; price: number; changePct: number; currency: string; logo?: string };

/** Classement du jour : plus fortes hausses ou baisses, en pilules à faire glisser. */
export function Trending({ items }: { items: Q[] }) {
  const [mode, setMode] = useState<"up" | "dn">("up");
  const list = [...items].sort((a, b) => (mode === "up" ? b.changePct - a.changePct : a.changePct - b.changePct)).slice(0, 5);
  return (
    <section className="block">
      <div className="phd">
        <h2>Tendances <em className="dx-g">du jour</em></h2>
        <nav className="dx-seg" aria-label="Classement">
          <button type="button" aria-pressed={mode === "up"} onClick={() => setMode("up")}>Hausses</button>
          <button type="button" aria-pressed={mode === "dn"} onClick={() => setMode("dn")}>Baisses</button>
        </nav>
      </div>
      <div className="dx-rail">
        {list.map((q) => (
          <Link key={q.symbol} href={`/actions/${encodeURIComponent(q.symbol)}`} className="dx-pill">
            <span className="dx-lg"><Logo symbol={q.symbol} name={q.name} src={q.logo} size={34} /></span>
            <span className="dx-n"><b>{q.symbol.split(".")[0]}</b><small>{q.name}</small></span>
            <span className="dx-v">{money(q.price, q.currency)}<small className={q.changePct >= 0 ? "up" : "dn"}>{pct(q.changePct, 2)}</small></span>
          </Link>
        ))}
      </div>
    </section>
  );
}
