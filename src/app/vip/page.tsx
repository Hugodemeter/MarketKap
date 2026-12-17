import Link from "next/link";
import { requireMember } from "@/lib/billing";
import { isAdvisor } from "@/lib/roles";
import { canChat, chatMessages, isRoom, type Room } from "@/lib/chat";
import { ChatRoom } from "@/components/ChatRoom";
import { PremiumLock } from "@/components/PremiumLock";

export const metadata = { title: "VIP" };
export const dynamic = "force-dynamic";

const ROOMS: [Room, string, string][] = [
  ["commun", "Chat commun", "Échangez avec tous les membres."],
  ["scale", "Chat Scale", "Le salon réservé aux membres Scale."],
];

/** Espace VIP : salons de discussion entre membres. */
export default async function Vip({ searchParams }: { searchParams: Promise<{ salon?: string }> }) {
  const user = await requireMember();
  const s = (await searchParams).salon ?? "";
  const room: Room = isRoom(s) ? s : "commun";
  const ok = canChat(user, room);
  const msgs = ok && user ? await chatMessages(room, user) : [];
  return (
    <div className="wrap vip">
      <div className="pagehd"><div><h1>VIP</h1><p className="mute">Les salons de discussion des membres MarketKap.</p></div></div>
      <nav className="vip-rooms" aria-label="Salons">
        {ROOMS.map(([k, l]) => (
          <Link key={k} href={`/vip?salon=${k}`} aria-current={k === room ? "page" : undefined} scroll={false}>
            {l}{!canChat(user, k) && <span aria-label="verrouillé"> 🔒</span>}
          </Link>
        ))}
      </nav>
      {ok ? (
        <>
          <p className="vip-note">{ROOMS.find(([k]) => k === room)![2]} Restez courtois : pas de conseil personnalisé, pas de démarchage. Les messages peuvent être modérés.</p>
          <ChatRoom key={room} room={room} initial={msgs} moderator={isAdvisor(user)} />
        </>
      ) : room === "scale" ? (
        <div className="vip-lock"><b>Salon réservé aux membres Scale</b><p>L&apos;accès est donné par l&apos;équipe Scale Investor. Contactez-nous si vous pensez y avoir droit.</p></div>
      ) : (
        <PremiumLock title="Rejoignez la discussion des membres" text="Le chat commun de l'espace VIP est réservé aux membres Premium." />
      )}
    </div>
  );
}
