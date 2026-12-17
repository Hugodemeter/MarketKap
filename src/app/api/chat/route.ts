import { getUser } from "@/lib/auth";
import { canChat, chatMessages, isRoom } from "@/lib/chat";

export const dynamic = "force-dynamic";

/** Derniers messages d'un salon, pour la mise à jour en direct (nouveaux messages et suppressions). */
export async function GET(req: Request) {
  const room = new URL(req.url).searchParams.get("room") ?? "";
  const user = await getUser();
  if (!user || !isRoom(room) || !canChat(user, room)) return Response.json({ error: "Accès refusé." }, { status: 403 });
  return Response.json({ msgs: await chatMessages(room, user) });
}
