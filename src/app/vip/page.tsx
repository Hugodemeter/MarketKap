import Link from "next/link";
import { requireMember } from "@/lib/billing";
import { isAdvisor } from "@/lib/roles";
import { canChat, chatMessages, isRoom, roomPreviews, type Room } from "@/lib/chat";
import { ChatRoom } from "@/components/ChatRoom";
import { PremiumLock } from "@/components/PremiumLock";

export const metadata = { title: "VIP" };
export const dynamic = "force-dynamic";

const ROOMS: Record<Room, { name: string; who: string; note: string; ini: string }> = {
  commun: { name: "Chat commun", who: "Membres Premium", note: "Échangez avec tous les membres.", ini: "C" },
  scale: { name: "Chat Scale", who: "Membres Scale", note: "Le salon réservé aux membres Scale.", ini: "S" },
};

const when = (iso: string) => {
  const d = new Date(iso), t = new Date();
  if (d.toDateString() === t.toDateString()) return d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Dubai" });
  return d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", timeZone: "Asia/Dubai" });
};

/**
 * Espace VIP, comme une messagerie : sur mobile, la liste des salons puis la discussion en plein écran ;
 * sur ordinateur, la liste à gauche et la discussion à droite.
 */
export default async function Vip({ searchParams }: { searchParams: Promise<{ salon?: string }> }) {
  const user = await requireMember();
  const s = (await searchParams).salon ?? "";
  const open = isRoom(s);
  const room: Room = open ? s : "commun";
  const ok = canChat(user, room);
  const [msgs, previews] = user ? await Promise.all([ok ? chatMessages(room, user) : [], roomPreviews(user)]) : [[], []];
  const r = ROOMS[room];
  return (
    <div className={`wa${open ? " wa-open" : ""}`}>
      <aside className="wa-side">
        <div className="wa-sh"><h1>VIP</h1><p>Les discussions des membres</p></div>
        <ul className="wa-rooms">
          {previews.map(({ room: k, last }) => {
            const R = ROOMS[k], locked = !canChat(user, k);
            return (
              <li key={k}>
                <Link href={`/vip?salon=${k}`} aria-current={k === room ? "page" : undefined} scroll={false}>
                  <i className="wa-av">{R.ini}</i>
                  <span className="wa-rt"><b>{R.name}</b>{last && <time>{when(last.at)}</time>}</span>
                  <span className="wa-rp">{locked ? <>🔒 {k === "scale" ? "Réservé aux membres Scale" : "Réservé aux membres Premium"}</> : last ? <>{last.mine ? "Vous" : last.author} : {last.body}</> : "Aucun message pour l'instant"}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </aside>
      <section className="wa-conv" aria-label={r.name}>
        <header className="wa-hd">
          <Link href="/vip" className="wa-back" aria-label="Retour aux discussions">‹</Link>
          <i className="wa-av">{r.ini}</i>
          <div><b>{r.name}</b><small>{r.who}</small></div>
        </header>
        {ok ? (
          <ChatRoom key={room} room={room} initial={msgs} moderator={isAdvisor(user)} note={`${r.note} Restez courtois : pas de conseil personnalisé, pas de démarchage. Les messages peuvent être modérés.`} />
        ) : room === "scale" ? (
          <div className="wa-lock"><div className="vip-lock"><b>Salon réservé aux membres Scale</b><p>L&apos;accès est donné par l&apos;équipe Scale Investor. Contactez-nous si vous pensez y avoir droit.</p></div></div>
        ) : (
          <div className="wa-lock"><PremiumLock title="Rejoignez la discussion des membres" text="Le chat commun de l'espace VIP est réservé aux membres Premium." /></div>
        )}
      </section>
    </div>
  );
}
