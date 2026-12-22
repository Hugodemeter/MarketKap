"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";
import { openModal } from "@/lib/modal";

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
            n.onclick = () => { window.focus(); location.href = "/stock-picks?vue=alertes"; };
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
          <Link href="/stock-picks?vue=alertes" onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))}><b>{t.name}</b><small>Notre portefeuille · à {fmt(t.price, t.currency)}</small></Link>
          <button aria-label="Fermer" onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))}>×</button>
        </div>
      ))}
    </div>
  );
}

const b64 = (s: string) => { const p = "=".repeat((4 - (s.length % 4)) % 4); const r = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(r, (c) => c.charCodeAt(0)); };

type St = "loading" | "unsupported" | "ios" | "denied" | "off" | "on" | "busy";

/**
 * Alertes push sur cet appareil (téléphone ou ordinateur), reçues même app fermée : état, activation, désactivation.
 * Sur iPhone, iOS ne les autorise que pour l'app ajoutée à l'écran d'accueil.
 */
function usePush() {
  const [st, setSt] = useState<St>("loading");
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
  return { st, enable, disable };
}

/** Téléphone ou tablette (iPad compris) : c'est là que la marche à suivre sert. */
function useMobile() {
  const [mobile, setMobile] = useState(false);
  useEffect(() => setMobile(/iphone|ipad|ipod|android/i.test(navigator.userAgent) || (/macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1)), []);
  return mobile;
}

/** Bouton ou carte d'activation des alertes (page Paramètres). */
export function NotifyButton({ card = false }: { card?: boolean }) {
  const { st, enable, disable } = usePush();
  if (card) return <NotifyCardView st={st} enable={enable} disable={disable} />;
  if (st === "loading" || st === "unsupported") return null;
  if (st === "ios") return <span className="mute sm lv-hint">Sur iPhone : ajoutez MarketKap à l&apos;écran d&apos;accueil (Partager, puis « Sur l&apos;écran d&apos;accueil ») pour recevoir les alertes.</span>;
  if (st === "denied") return <span className="mute sm">Notifications bloquées dans les réglages du navigateur</span>;
  if (st === "on") return <span className="lv-ok">✓ Alertes activées sur cet appareil <button className="lv-link" onClick={disable}>Désactiver</button></span>;
  return <button className="pill-btn dark" onClick={enable} disabled={st === "busy"}>{st === "busy" ? "Activation…" : "Activer les alertes sur cet appareil"}</button>;
}

/** État des alertes sur cet appareil, en un mot (ligne « Notifications » du Profil). */
export function PushState() {
  const { st } = usePush();
  return <em>{st === "on" ? "Activées" : st === "denied" ? "Bloquées" : st === "off" || st === "ios" ? "À activer" : ""}</em>;
}

/** Recharge les données de la page à intervalle régulier (cours et mouvements). */
export function AutoRefresh({ seconds = 30 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => { const id = setInterval(() => document.visibilityState === "visible" && router.refresh(), seconds * 1000); return () => clearInterval(id); }, [router, seconds]);
  return null;
}

const NT_TITLE = (mobile: boolean) => (mobile ? "Alertes sur votre téléphone" : "Alertes sur cet ordinateur");
const NT_TEXT = "Une notification à chaque achat ou vente de notre portefeuille, même quand MarketKap est fermé. À activer sur chaque appareil.";
type Ctl = { st: St; enable: () => void; disable: () => void };

/** Bouton d'activation, ou l'état des alertes sur cet appareil. */
function NtAction({ st, mobile, enable, disable }: Ctl & { mobile: boolean }) {
  if (st === "on") return <span className="lv-ok">✓ Activées sur cet appareil <button className="lv-link" onClick={disable}>Désactiver</button></span>;
  if (st === "off" || st === "busy") return <button className="pill-btn dark" onClick={enable} disabled={st === "busy"}>{st === "busy" ? "Activation…" : "Activer les notifications"}</button>;
  if (st === "denied") return <span className="mute sm">{mobile ? "Bloquées sur cet appareil" : "Bloquées : autorisez-les dans les réglages du navigateur (icône à gauche de l'adresse)"}</span>;
  if (st === "loading") return null;
  return <span className="mute sm">{st === "ios" ? "Étape 1 d'abord ↓" : "Non disponible sur ce navigateur"}</span>;
}

/** Marche à suivre sur téléphone, tant qu'il n'y a pas d'app sur l'App Store. */
function NtSteps({ st, step3 }: { st: St; step3: React.ReactNode }) {
  return (
    <div className="nt-steps">
      <div><b>iPhone</b> (iOS 16.4 ou plus), en attendant l&apos;app sur l&apos;App Store :
        <ol><li>Ouvrez MarketKap dans <b>Safari</b>.</li><li>Touchez <b>Partager</b> (le carré avec la flèche), puis <b>« Sur l&apos;écran d&apos;accueil »</b>.</li><li>{step3}</li></ol>
      </div>
      <div><b>Android</b> : touchez <b>« Activer les notifications »</b> dans Chrome, puis <b>Autoriser</b>. Vous pouvez aussi installer l&apos;app via le menu ⋮, « Ajouter à l&apos;écran d&apos;accueil ».</div>
      {st === "denied" && <div className="nt-warn">Les notifications ont été refusées. Pour les réactiver : iPhone, Réglages › Notifications › MarketKap ; Android, Chrome › ⋮ › Paramètres › Notifications.</div>}
    </div>
  );
}

/** Carte « Alertes sur votre téléphone » (page Paramètres) : bouton d'activation et marche à suivre. */
function NotifyCardView({ st, enable, disable }: Ctl) {
  // La marche à suivre ne sert que sur téléphone ou tablette ; sur ordinateur, seul le bouton reste (Hugo 20/12).
  const mobile = useMobile();
  if (!mobile && (st === "unsupported" || st === "loading")) return null;
  return (
    <section className="nt-card" aria-label={NT_TITLE(mobile)}>
      <div className="nt-hd">
        <div><b>{NT_TITLE(mobile)}</b><small>{NT_TEXT}</small></div>
        <NtAction st={st} mobile={mobile} enable={enable} disable={disable} />
      </div>
      {mobile && st !== "on" && <NtSteps st={st} step3={<>Ouvrez MarketKap depuis la nouvelle icône, revenez ici et touchez <b>« Activer les notifications »</b>, puis <b>Autoriser</b>.</>} />}
    </section>
  );
}

/**
 * Cloche en haut à droite de Stock Picks (Hugo 21/12) : remplace la carte des alertes sur téléphone comme sur ordinateur.
 * Un toucher ouvre la pop-up avec le bouton d'activation et, sur téléphone, la marche à suivre.
 */
export function NotifyBell() {
  const { st, enable, disable } = usePush();
  const mobile = useMobile();
  const ref = useRef<HTMLDialogElement>(null);
  const close = () => ref.current?.close();
  const label = st === "on" ? "Alertes activées sur cet appareil" : "Alertes sur cet appareil";
  return (
    <>
      <button type="button" className={`nt-bell${st === "on" ? " on" : ""}`} onClick={() => openModal(ref.current)} aria-haspopup="dialog" aria-label={label} title={label}>
        <Icon name="bell" size={20} />
      </button>
      <dialog ref={ref} className="modal nt-dlg" aria-labelledby="nt-title" onClick={(e) => { if (e.target === ref.current) close(); }}>
        <div className="modal-in">
          <div className="phd"><h2 id="nt-title">{NT_TITLE(mobile)}</h2><button type="button" className="x" onClick={close} aria-label="Fermer">✕</button></div>
          <p className="mute sm nt-txt">{NT_TEXT}</p>
          <div className="nt-act"><NtAction st={st} mobile={mobile} enable={enable} disable={disable} /></div>
          {mobile && st !== "on" && <NtSteps st={st} step3={<>Ouvrez MarketKap depuis la nouvelle icône, touchez la cloche en haut à droite de Stock Picks, puis <b>« Activer les notifications »</b> et <b>Autoriser</b>.</>} />}
        </div>
      </dialog>
    </>
  );
}
