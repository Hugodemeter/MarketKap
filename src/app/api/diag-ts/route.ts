// Route de vérification temporaire : la source de comptes Yahoo répond-elle depuis Vercel ?
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const s = new URL(req.url).searchParams.get("s") ?? "MC.PA";
  const out: Record<string, unknown> = {};
  for (const host of ["query1", "query2"]) {
    const url = `https://${host}.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/${encodeURIComponent(s)}?symbol=${encodeURIComponent(s)}&type=annualTotalRevenue,quarterlyTotalRevenue,annualNetIncome,annualOrdinarySharesNumber&period1=1420070400&period2=${Math.floor(Date.now() / 1000)}`;
    try {
      const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36", Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(8000) });
      out[host] = { status: r.status, body: (await r.text()).slice(0, 1500) };
    } catch (e) { out[host] = String(e); }
  }
  return Response.json(out);
}
