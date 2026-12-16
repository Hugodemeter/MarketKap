import { market } from "@/lib/market";

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q") ?? "";
  try {
    return Response.json(await market.search(q.slice(0, 40)));
  } catch {
    return Response.json([], { status: 502 });
  }
}
