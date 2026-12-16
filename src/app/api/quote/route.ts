import { market } from "@/lib/market";

export async function GET(req: Request) {
  const s = new URL(req.url).searchParams.get("symbol")?.slice(0, 20);
  if (!s) return Response.json(null, { status: 400 });
  const [q] = await market.quotes([s]).catch(() => []);
  return Response.json(q ?? null, { status: q ? 200 : 404 });
}
