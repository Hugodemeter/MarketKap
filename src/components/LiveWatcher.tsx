"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type T = { id: string; symbol: string; name: string; side: "buy" | "sell"; price: number; currency: string; createdAt: string };
const fmt = (v: number, c: string) => { try { return new Intl.NumberFormat("fr-FR", { style: "currency", currency: c }).format(v); } catch { return `${v} ${c}`; } };

/**
 * Alertes en direct (comptes Premium) : interroge le serveur toutes les 30 s et annonce chaque nouvel achat ou vente
 * de notre portefeuille par un bandeau dans l'app, et par une notification de l'appareil si elle a été autorisée.
 */
export function LiveWatcher() {
  const router = useRouter();
  const since = useRef(new Date().toISOString());
  const [toasts, setToasts] = useState<T[]>([]);
  useEffect(() => {
    let stop = false;
    const tick = async () => {
      if (document.visibilityState === "hidden" && !("Notification" in window && Notification.permission === "granted")) return;
      try {
        const r = await fetch(`/api/live?depuis=${encodeURIComponent(since.current)}`, { cache: "no-store" });
        if (!r.ok) return;
        const j: { trades: T[]; now: string } = await r.json();
        if (stop) return;
        since.current = j.now ?? new Date().toISOString();
        if (!j.trades.length) return;
        setToasts((t) => [...j.trades, ...t].slice(0, 3));
        router.refresh();
        if ("Notification" in window && Notification.permission === "granted") {
          for (const t of j.trades) {
            const n = new Notification(`${t.side === "buy" ? "Achat" : "Vente"} : ${t.name}`, { body: `Nouveau mouvement dans notre portefeuille à ${fmt(t.price, t.currency)}`, icon: "/icon-192.png", tag: t.id });
            n.onclick = () => { window.focus(); location.href = "/notre-portefeuille"; };
          }
        }
      } catch { /* hors ligne : on réessaie au prochain passage */ }
    };
    const id = setInterval(tick, 30_000);
    const vis = () => document.visibilityState === "visible" && tick();
    document.addEventListener("visibilitychange", vis);
    return () => { stop = true; clearInterval(id); document.removeEventListener("visibilitychange", vis); };
  }, [router]);
  if (!toasts.length) return null;
  return (
    <div className="lv-toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="lv-toast">
          <span className={`lv-side ${t.side}`}>{t.side === "buy" ? "Achat" : "Vente"}</span>
          <Link href="/notre-portefeuille" onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))}><b>{t.name}</b><small>Notre portefeuille · à {fmt(t.price, t.currency)}</small></Link>
          <button aria-label="Fermer" onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))}>×</button>
        </div>
      ))}
    </div>
  );
}

/** Active les notifications de l'appareil pour les mouvements de notre portefeuille (tant que l'app est ouverte). */
export function NotifyButton() {
  const [state, setState] = useState<"unsupported" | NotificationPermission | null>(null);
  useEffect(() => setState("Notification" in window ? Notification.permission : "unsupported"), []);
  if (state === null || state === "unsupported") return null;
  if (state === "granted") return <span className="lv-ok">✓ Notifications activées sur cet appareil</span>;
  if (state === "denied") return <span className="mute sm">Notifications bloquées dans le navigateur</span>;
  return <button className="pill-btn" onClick={async () => setState(await Notification.requestPermission())}>Activer les notifications</button>;
}

/** Recharge les données de la page à intervalle régulier (cours et mouvements). */
export function AutoRefresh({ seconds = 30 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => { const id = setInterval(() => document.visibilityState === "visible" && router.refresh(), seconds * 1000); return () => clearInterval(id); }, [router, seconds]);
  return null;
}
