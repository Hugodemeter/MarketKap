"use client";
import { useEffect, useRef, useState } from "react";

type M = { role: "user" | "assistant"; content: string };
const IDEAS = [
  "Mon portefeuille respecte-t-il la méthode ?",
  "Explique-moi la thèse du dernier stock pick",
  "Comment savoir si ma thèse est cassée ?",
  "Suis-je trop concentré sur un secteur ?",
];

/** Conversation avec Luke (gardée dans le navigateur pour la session). */
export function LukeChat({ left: left0, limit }: { left: number; limit: number }) {
  const [msgs, setMsgs] = useState<M[]>([]);
  const loaded = useRef(false);
  useEffect(() => { try { setMsgs(JSON.parse(sessionStorage.getItem("luke") ?? "[]")); } catch {} loaded.current = true; }, []);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState(left0);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { if (loaded.current) try { sessionStorage.setItem("luke", JSON.stringify(msgs)); } catch {} end.current?.scrollIntoView({ block: "end" }); }, [msgs]);

  const send = async (q: string) => {
    const body = q.trim();
    if (!body || busy) return;
    const next: M[] = [...msgs, { role: "user", content: body }];
    setMsgs(next); setText(""); setBusy(true);
    try {
      const r = await fetch("/api/luke", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: next }) });
      const d = await r.json();
      if (typeof d.left === "number") setLeft(d.left);
      setMsgs([...next, { role: "assistant", content: d.text ?? d.error ?? "Erreur inattendue." }]);
    } catch {
      setMsgs([...next, { role: "assistant", content: "Connexion impossible. Réessaie dans un instant." }]);
    } finally { setBusy(false); }
  };

  return (
    <div className="lk">
      <div className="lk-log" aria-live="polite">
        {!msgs.length && (
          <div className="lk-empty">
            <p>Pose une question sur ton portefeuille, la méthode Scale Investor ou une entreprise.</p>
            <div className="lk-ideas">{IDEAS.map((i) => <button key={i} type="button" onClick={() => send(i)}>{i}</button>)}</div>
          </div>
        )}
        {msgs.map((m, i) => <div key={i} className={`lk-m ${m.role}`}>{m.content}</div>)}
        {busy && <div className="lk-m assistant lk-typing" aria-label="Luke écrit">…</div>}
        <div ref={end} />
      </div>
      <form className="lk-in" onSubmit={(e) => { e.preventDefault(); send(text); }}>
        <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Écris ta question à Luke" rows={1} maxLength={2000}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(text); } }} aria-label="Ta question" />
        <button className="acc" disabled={busy || !text.trim()}>Envoyer</button>
      </form>
      <p className="lk-foot">{left} question{left > 1 ? "s" : ""} restante{left > 1 ? "s" : ""} ce mois-ci sur {limit} · {msgs.length > 0 && <button type="button" onClick={() => setMsgs([])}>Nouvelle conversation</button>} Luke est une IA : il peut se tromper. Information pédagogique, pas un conseil en investissement.</p>
    </div>
  );
}
