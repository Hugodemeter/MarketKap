import Link from "next/link";
import { market } from "@/lib/market";
import { compact, money, pct, tone } from "@/lib/format";
import { SearchBox } from "@/components/SearchBox";

export const metadata = { title: "Actions" };

export default async function ActionsPage() {
  const quotes = await market.quotes(await market.featured()).catch(() => []);
  return (
    <section className="band">
      <div className="wrap stackv">
        <div className="row" style={{ justifyContent: "space-between", alignItems: "end" }}>
          <div><h1>Actions</h1><p className="mute" style={{ margin: "8px 0 0" }}>Recherchez n&apos;importe quelle entreprise cotée, ou partez de cette sélection.</p></div>
          <SearchBox id="search-main" placeholder="Nom ou symbole" />
        </div>
        <div className="panel scroll">
          <table className="stack">
            <thead><tr><th>Symbole</th><th>Entreprise</th><th>Cours</th><th>Jour</th><th>Plus haut 52 sem.</th><th>Capitalisation</th></tr></thead>
            <tbody>
              {quotes.map((q) => (
                <tr key={q.symbol}>
                  <td><Link href={`/actions/${encodeURIComponent(q.symbol)}`}>{q.symbol}</Link></td>
                  <td style={{ textAlign: "left", whiteSpace: "normal" }}>{q.name}</td>
                  <td>{money(q.price, q.currency)}</td>
                  <td className={tone(q.changePct)}>{pct(q.changePct, 2)}</td>
                  <td>{pct(q.price / q.yearHigh - 1)}</td>
                  <td>{compact(q.marketCap, q.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!quotes.length && <p className="mute">Cotations indisponibles pour le moment.</p>}
        </div>
      </div>
    </section>
  );
}
