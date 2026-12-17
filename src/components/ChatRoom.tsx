"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import type { ChatMsg } from "@/lib/chat";
import { deleteChatMessage, sendChatMessage } from "@/lib/actions";

const time = (iso: string) => new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
const dayOf = (iso: string) => {
  const d = new Date(iso), t = new Date();
  const y = new Date(t); y.setDate(t.getDate() - 1);
  if (d.toDateString() === t.toDateString()) return "Aujourd'hui";
  if (d.toDateString() === y.toDateString()) return "Hier";
  return d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
};

/** Salon de discussion : messages mis à jour toutes les 4 secondes, envoi avec Entrée (Maj+Entrée pour aller à la ligne). */
export function ChatRoom({ room, initial, moderator }: { room: string; initial: ChatMsg[]; moderator: boolean }) {
  const [msgs, setMsgs] = useState(initial);
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const list = useRef<HTMLDivElement>(null);
  const stick = useRef(true);

  const refresh = async () => {
    const r = await fetch(`/api/chat?room=${room}`, { cache: "no-store" }).catch(() => null);
    if (r?.ok) { const j = await r.json(); setMsgs(j.msgs); }
  };
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === "visible") refresh(); }, 4000);
    return () => clearInterval(t);
  }, [room]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const el = list.current; if (el && stick.current) el.scrollTop = el.scrollHeight; }, [msgs]);

  const send = () => {
    const body = text.trim();
    if (!body || pending) return;
    setErr("");
    start(async () => {
      const r = await sendChatMessage(room, body);
      if (r.error) { setErr(r.error); return; }
      setText(""); stick.current = true; await refresh();
    });
  };
  const remove = (id: string) => start(async () => { await deleteChatMessage(id); setMsgs((m) => m.filter((x) => x.id !== id)); });

  return (
    <div className="chat">
      <div className="chat-list" ref={list} onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}>
        {!msgs.length && <p className="chat-empty">Aucun message pour l&apos;instant. Lancez la discussion.</p>}
        {msgs.map((m, i) => {
          const prev = msgs[i - 1];
          const newDay = !prev || dayOf(prev.at) !== dayOf(m.at);
          const grouped = !newDay && prev && prev.userId === m.userId && +new Date(m.at) - +new Date(prev.at) < 5 * 60e3;
          return (
            <div key={m.id}>
              {newDay && <div className="chat-day"><span>{dayOf(m.at)}</span></div>}
              <div className={`chat-m${m.mine ? " me" : ""}${grouped ? " grp" : ""}`}>
                {!grouped && <div className="chat-a"><b className={m.staff ? "staff" : ""}>{m.mine ? "Vous" : m.author}</b>{m.staff && <span className="chat-badge">Équipe</span>}<time>{time(m.at)}</time></div>}
                <div className="chat-b">
                  <p>{m.body}</p>
                  {(m.mine || moderator) && <button type="button" className="chat-x" onClick={() => remove(m.id)} aria-label="Supprimer le message" title="Supprimer">✕</button>}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <form className="chat-in" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Écrire un message…" rows={1} maxLength={2000}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} aria-label="Votre message" />
        <button type="submit" disabled={pending || !text.trim()}>Envoyer</button>
      </form>
      {err && <p className="chat-err" role="alert">{err}</p>}
    </div>
  );
}
