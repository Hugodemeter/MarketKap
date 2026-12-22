import type { NextRequest } from "next/server";
import { getUser } from "@/lib/auth";
import { companyPage } from "@/lib/companies";

/** Suite de la liste « Toutes les entreprises » (bouton « Afficher la suite »). */
export async function GET(req: NextRequest) {
  if (!(await getUser())) return Response.json({ error: "non connecté" }, { status: 401 });
  const p = Object.fromEntries(req.nextUrl.searchParams);
  const page = Math.min(Math.max(Math.trunc(Number(p.page)) || 0, 0), 5000);
  return Response.json(await companyPage(p, page));
}
