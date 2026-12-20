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
            n.onclick = () => { window.focus(); location.href = "/stock-picks?onglet=portefeuille"; };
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
          <Link href="/stock-picks?onglet=portefeuille" onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))}><b>{t.name}</b><small>Notre portefeuille · à {fmt(t.price, t.currency)}</small></Link>
          <button aria-label="Fermer" onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))}>×</button>
        </div>
      ))}
    </div>
  );
}

const b64 = (s: string) => { const p = "=".repeat((4 - (s.length % 4)) % 4); const r = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(r, (c) => c.charCodeAt(0)); };

/**
 * Alertes push sur cet appareil (téléphone ou ordinateur), reçues même app fermée.
 * Sur iPhone, iOS ne les autorise que pour l'app ajoutée à l'écran d'accueil.
 */
export function NotifyButton({ card = false }: { card?: boolean }) {
  const [st, setSt] = useState<"loading" | "unsupported" | "ios" | "denied" | "off" | "on" | "busy">("loading");
  useEffect(() => {
    (async () => {
      const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) && !(window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone);
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return setSt(ios ? "ios" : "unsupported");
      if (Notification.permission === "denied") return setSt("denied");
      const reg = await navigator.serviceWorker.register("/sw.js");
      setSt((await reg.pushManager.getSubscription()) ? "on" : "off");
    })().catch(() => setSt("unsupported"));
  }, []);
  const enable = async () => {
    setSt("busy");
    try {
      if ((await Notification.requestPermission()) !== "granted") return setSt("denied");
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const { key } = await (await fetch("/api/push")).json();
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(key) });
      const r = await fetch("/api/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sub.toJSON()) });
      setSt(r.ok ? "on" : "off");
    } catch { setSt("off"); }
  };
  const disable = async () => {
    setSt("busy");
    const reg = await navigator.serviceWorker.getRegistration("/sw.js");
    const sub = await reg?.pushManager.getSubscription();
    if (sub) { await fetch("/api/push", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) }); await sub.unsubscribe(); }
    setSt("off");
  };
  if (card) return <NotifyCardView st={st} enable={enable} disable={disable} />;
  if (st === "loading" || st === "unsupported") return null;
  if (st === "ios") return <span className="mute sm lv-hint">Sur iPhone : ajoutez MarketKap à l&apos;écran d&apos;accueil (Partager, puis « Sur l&apos;écran d&apos;accueil ») pour recevoir les alertes.</span>;
  if (st === "denied") return <span className="mute sm">Notifications bloquées dans les réglages du navigateur</span>;
  if (st === "on") return <span className="lv-ok">✓ Alertes activées sur cet appareil <button className="lv-link" onClick={disable}>Désactiver</button></span>;
  return <button className="pill-btn dark" onClick={enable} disabled={st === "busy"}>{st === "busy" ? "Activation…" : "Activer les alertes sur cet appareil"}</button>;
}

/** Recharge les données de la page à intervalle régulier (cours et mouvements). */
export function AutoRefresh({ seconds = 30 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => { const id = setInterval(() => document.visibilityState === "visible" && router.refresh(), seconds * 1000); return () => clearInterval(id); }, [router, seconds]);
  return null;
}

type St = "loading" | "unsupported" | "ios" | "denied" | "off" | "on" | "busy";
/** Carte « Alertes sur votre téléphone » : bouton d'activation et marche à suivre, tant qu'il n'y a pas d'app sur l'App Store. */
function NotifyCardView({ st, enable, disable }: { st: St; enable: () => void; disable: () => void }) {
  // La marche à suivre ne sert que sur téléphone ou tablette ; sur ordinateur, seul le bouton reste (Hugo 20/12).
  const [mobile, setMobile] = useState(false);
  useEffect(() => setMobile(/iphone|ipad|ipod|android/i.test(navigator.userAgent) || (/macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1)), []);
  if (!mobile && (st === "unsupported" || st === "loading")) return null;
  return (
    <section className="nt-card" aria-label="Alertes sur votre téléphone">
      <div className="nt-hd">
        <div><b>{mobile ? "Alertes sur votre téléphone" : "Alertes sur cet ordinateur"}</b><small>Une notification à chaque achat ou vente de notre portefeuille, même quand MarketKap est fermé. À activer sur chaque appareil.</small></div>
        {st === "on" ? <span className="lv-ok">✓ Activées sur cet appareil <button className="lv-link" onClick={disable}>Désactiver</button></span>
          : st === "off" || st === "busy" ? <button className="pill-btn dark" onClick={enable} disabled={st === "busy"}>{st === "busy" ? "Activation…" : "Activer les notifications"}</button>
          : st === "denied" ? <span className="mute sm">{mobile ? "Bloquées sur cet appareil" : "Bloquées : autorisez-les dans les réglages du navigateur (icône à gauche de l'adresse)"}</span>
          : st === "loading" ? null
          : <span className="mute sm">{st === "ios" ? "Étape 1 d'abord ↓" : "Non disponible sur ce navigateur"}</span>}
      </div>
      {mobile && st !== "on" && (
        <div className="nt-steps">
          <div><b>iPhone</b> (iOS 16.4 ou plus), en attendant l&apos;app sur l&apos;App Store :
            <ol><li>Ouvrez MarketKap dans <b>Safari</b>.</li><li>Touchez <b>Partager</b> (le carré avec la flèche), puis <b>« Sur l&apos;écran d&apos;accueil »</b>.</li><li>Ouvrez MarketKap depuis la nouvelle icône, revenez ici et touchez <b>« Activer les notifications »</b>, puis <b>Autoriser</b>.</li></ol>
          </div>
          <div><b>Android</b> : touchez <b>« Activer les notifications »</b> dans Chrome, puis <b>Autoriser</b>. Vous pouvez aussi installer l&apos;app via le menu ⋮, « Ajouter à l&apos;écran d&apos;accueil ».</div>
          {st === "denied" && <div className="nt-warn">Les notifications ont été refusées. Pour les réactiver : iPhone, Réglages › Notifications › MarketKap ; Android, Chrome › ⋮ › Paramètres › Notifications.</div>}
        </div>
      )}
    </section>
  );
}
