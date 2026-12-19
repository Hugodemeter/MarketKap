import Link from "next/link";
import { isPremium, requireMember } from "@/lib/billing";
import { isAdvisor } from "@/lib/roles";
import { market } from "@/lib/market";
import { money, pct, tone } from "@/lib/format";
import { allPicks, WEEK_COUNT, type PickRow } from "@/lib/picks";
import { CallForm } from "@/components/CallForm";
import { PickFeature } from "@/components/PickCard";
import { BlurList } from "@/components/BlurList";
import { Logo } from "@/components/Logo";
import { Kpi } from "@/components/Viz";
import { MiniPicks } from "@/components/MiniPicks";
import { Suspense } from "react";
import type { TopPick } from "@/lib/toppick";

// Rédaction par l'IA : laisser jusqu'à 5 minutes.
export const maxDuration = 300;

export const metadata = { title: "Stock Picks" };

const date = (d: Date) => d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Dubai" });
const asTop = (c: PickRow): TopPick => ({ symbol: c.symbol, name: c.name, logo: market.logo(c.symbol), title: c.title, thesis: c.thesis, price: c.now, currency: c.currency, entryPrice: c.entryPrice, targetPrice: c.targetPrice, since: c.createdAt, fromCall: true });

export default async function StockPicksPage() {
  const user = await requireMember();
  const advisor = isAdvisor(user);
  const premium = isPremium(user);
  const rows = await allPicks();
  const fresh = rows.filter((r) => r.fresh);
  const today = fresh[0] ?? null;
  const week = fresh;
  const old = rows.filter((r) => !r.fresh).sort((a, b) => b.perf - a.perf);
  const avg = (a: PickRow[]) => (a.length ? a.reduce((s, r) => s + r.perf, 0) / a.length : null);
  // Durée couverte par la moyenne : du plus ancien pick clôturé à aujourd'hui.
  const first = old.length ? old.reduce((m, r) => (r.createdAt < m ? r.createdAt : m), old[0].createdAt) : null;
  const months = first ? Math.max(1, Math.round((Date.now() - first.getTime()) / (30.44 * 86400_000))) : 0;
  const span = months >= 24 && months % 12 === 0 ? `${months / 12} ans` : `${months} mois`;
  const since = first?.toLocaleDateString("fr-FR", { month: "long", year: "numeric", timeZone: "Asia/Dubai" });
  const best = week.length ? week.reduce((m, r) => (r.perf > m.perf ? r : m)) : null;

  return (
    <div className="wrap">
      <div className="pagehd">
        <div><h1>Stock Picks</h1><p className="mute">Une action chaque matin à 9 h, passée au filtre de la méthode, et un récap chaque semaine.</p></div>
      </div>
      <Suspense fallback={<div className="mini3" aria-busy="true" />}><MiniPicks premium={premium} advisor={advisor} /></Suspense>
      <div className="kpi4 three" style={{ marginBottom: 16, marginTop: 16 }}>
        <Kpi hi icon="megaphone" title="Stock picks publiés" value={String(rows.length)} sub="un chaque matin à 9 h" />
        <Kpi icon="chart" title="Performance moyenne" value={pct(avg(old))} unit={first ? `sur ${span}` : undefined} sub={`moyenne de ${old.length} stock pick${old.length > 1 ? "s" : ""}${since ? `, depuis ${since}` : ""}`} />
        <Kpi icon="target" title="Picks de la semaine" value={premium ? pct(avg(week)) : "🔒"} sub={premium ? "performance moyenne" : "réservé Premium"} />
      </div>

      <div className={advisor ? "grid2" : ""}>
        <div className="stackv">
          <section className="sp-sec">
            <div className="phd"><h2>Stock pick du jour</h2>{today && <span className="mute sm">Publié le {date(today.createdAt)}</span>}</div>
            {!premium ? <PickFeature big kicker="Stock pick du jour" locked />
              : today ? <PickFeature big kicker={`Stock pick du ${date(today.createdAt)}`} pick={asTop(today)} href={`/actions/${encodeURIComponent(today.symbol)}?onglet=analyse`} />
              : <div className="panel empty"><p className="mute">Le prochain stock pick sera publié demain à 9 h.</p></div>}
          </section>

          <section className="panel sp-sec" id="semaine">
            <div className="phd"><h2>Sum up de la semaine</h2><span className="mute sm">les {WEEK_COUNT} derniers picks</span></div>
            {!premium ? <BlurList title={`Nos ${WEEK_COUNT} top picks de la semaine`} rows={7} /> : !week.length ? <p className="mute">Aucun stock pick cette semaine pour le moment.</p> : (
              <>
                <p className="sp-sum">{week.length} stock pick{week.length > 1 ? "s" : ""} sur les 7 derniers jours, performance moyenne <b className={tone(avg(week) ?? 0)}>{pct(avg(week))}</b>{best && <> ; meilleur : <b>{best.name}</b> <b className={tone(best.perf)}>{pct(best.perf)}</b></>}.</p>
                <div className="list">{week.map((c) => <PickLine key={c.id} c={c} advisor={advisor} />)}</div>
              </>
            )}
          </section>

          <section className="panel sp-sec">
            <div className="phd"><h2>Anciens stock picks</h2><span className="mute sm">Performance depuis l&apos;annonce</span></div>
            {old.length ? <div className="list">{old.map((c) => <PickLine key={c.id} c={c} advisor={advisor} />)}</div>
              : <p className="mute">Chaque nouveau pick fait sortir le plus ancien des {WEEK_COUNT} picks de la semaine, qui rejoint alors cette liste.</p>}
            <p className="note">Tous nos anciens stock picks sont listés, gagnants comme perdants, classés du plus performant au moins performant. Performance depuis le cours de publication, hors frais et dividendes. Les performances passées ne préjugent pas des performances futures ; ceci n&apos;est pas un conseil en investissement.</p>
          </section>
        </div>
        {advisor && (
          <div className="stackv" style={{ alignContent: "start" }}>
            <div className="panel"><h2>Publier un stock pick</h2><p className="mute sm">Le pick du jour est choisi automatiquement chaque matin à 9 h. Vous pouvez aussi publier le vôtre, avec votre thèse et votre objectif.</p><CallForm /></div>
          </div>
        )}
      </div>
    </div>
  );
}

function PickLine({ c, advisor }: { c: PickRow; advisor?: boolean }) {
  if (advisor) return <div className="li-edit"><PickLine c={c} /><Link className="sm" href={`/actions/${encodeURIComponent(c.symbol)}?onglet=analyse#modifier`} aria-label={`Modifier le stock pick ${c.name}`}>Modifier</Link></div>;
  return (
    <Link className="li" href={`/actions/${encodeURIComponent(c.symbol)}?onglet=analyse`}>
      <span className="withlogo"><Logo symbol={c.symbol} name={c.name} src={market.logo(c.symbol)} /><span><b>{c.name}</b><small>{c.title}</small></span></span>
      <span className="mute sm">{date(c.createdAt)}</span>
      <span className="r"><b className={tone(c.perf)}>{pct(c.perf)}</b><small>{c.status === "open" ? money(c.now, c.currency) : "clôturé"}</small></span>
    </Link>
  );
}
