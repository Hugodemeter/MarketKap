"use client";
import Link from "next/link";
import { useState } from "react";
import { money, pct } from "@/lib/format";
import { Logo } from "./Logo";

type Q = { symbol: string; name: string; price: number; changePct: number; currency: string; logo?: string };

/** Classement du jour : plus fortes hausses ou baisses, avec un grand numéro de rang. */
export function Trending({ items }: { items: Q[] }) {
  const [mode, setMode] = useState<"up" | "dn">("up");
  const list = [...items].sort((a, b) => (mode === "up" ? b.changePct - a.changePct : a.changePct - b.changePct)).slice(0, 8);
  return (
    <>
      <nav className="chips" aria-label="Classement">
        <button type="button" aria-pressed={mode === "up"} onClick={() => setMode("up")}>▲ Hausses</button>
        <button type="button" aria-pressed={mode === "dn"} onClick={() => setMode("dn")}>▼ Baisses</button>
      </nav>
      <div className="hscroll">
        {list.map((q, i) => (
          <Link key={q.symbol} href={`/actions/${encodeURIComponent(q.symbol)}`} className="trend">
            <span className="rank">{i + 1}</span>
            <span className="t-b">
              <span className="t-h"><b>{q.symbol.split(".")[0]}</b><Logo symbol={q.symbol} name={q.name} src={q.logo} size={22} /></span>
              <span className="t-p">{money(q.price, q.currency)} <em className={q.changePct >= 0 ? "up" : "dn"}>{q.changePct >= 0 ? "▲" : "▼"} {pct(Math.abs(q.changePct), 2, false)}</em></span>
            </span>
          </Link>
        ))}
      </div>
    </>
  );
}
