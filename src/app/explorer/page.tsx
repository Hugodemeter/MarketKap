import Link from "next/link";
import { isPremium, requireMember } from "@/lib/billing";
import { PickFeature } from "@/components/PickCard";
import { hasYearPick, yearPick } from "@/lib/toppick";
import { allPicks, WEEK_COUNT } from "@/lib/picks";
import { PICK_YEAR, PREMIUM, euro } from "@/lib/offers";
import { cache, Suspense } from "react";
import { screen, STRATEGY, type Pick } from "@/lib/strategy";
import { market } from "@/lib/market";
import { compact, money, pct, tone } from "@/lib/format";
import { SearchBox } from "@/components/SearchBox";
import { Logo } from "@/components/Logo";
import { Trending } from "@/components/Trending";
import { indexQuotes, lightQuotes, type LightQuote } from "@/lib/market/catalog";
import { POPULAR, THEMES } from "@/lib/discover";

function QCard({ q }: { q: LightQuote }) {
  return (
    <Link href={`/actions/${encodeURIComponent(q.symbol)}`} className="qcard">
      <Logo symbol={q.symbol} name={q.name} src={q.logo} size={40} />
      <span className="q-n"><b>{q.name}</b><small>{q.symbol.split(".")[0]}</small></span>
      <span className="q-p"><b>{money(q.price, q.currency)}</b><small className={tone(q.changePct)}>{q.changePct >= 0 ? "▲" : "▼"} {pct(Math.abs(q.changePct), 2, false)}</small></span>
    </Link>
  );
}

export const metadata = { title: "Découvrir" };
type P = { searchParams: Promise<{ secteur?: string; tout?: string; theme?: string }> };


function PickCard({ p, badge }: { p: Pick; badge?: React.ReactNode }) {
  return (
    <Link href={`/actions/${encodeURIComponent(p.symbol)}`} className="panel pick">
      <div className="phd" style={{ margin: 0, alignItems: "center" }}>
        <span className="withlogo"><Logo symbol={p.symbol} name={p.name} src={p.logo} size={42} /><span><h3>{p.name}</h3><span className="mute sm">{p.symbol} · {p.sector}</span></span></span>
      </div>
      {badge}
      <div className="ratios" style={{ gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 8 }}>
        {[["Croissance CA (3 ans)", pct(p.metrics.growth, 0)], ["Marge op. vs 3 ans", p.metrics.marginDelta == null ? "—" : `${p.metrics.marginDelta >= 0 ? "+" : ""}${(p.metrics.marginDelta * 100).toFixed(1).replace(".", ",")} pts`], ["Croissance FCF", pct(p.metrics.fcfGrowth, 0)], ["Dilution / an", pct(p.metrics.dilution, 1)]].map(([a, b]) => (
          <div key={a} style={{ background: "var(--panel2)" }}><span className="mute sm">{a}</span><b style={{ fontSize: 17 }}>{b}</b></div>
        ))}
      </div>
      <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
        <span><b>{money(p.price, p.currency)}</b> <span className={`sm ${tone(p.changePct)}`}>{pct(p.changePct, 2)}</span></span>
        <span className="mute sm">{compact(p.marketCap, p.currency)} · {pct(p.metrics.fromHigh, 0)} du plus haut</span>
      </div>
    </Link>
  );
}

export default async function Explorer({ searchParams }: P) {
  const premium = isPremium(await requireMember());
  const { secteur, tout, theme } = await searchParams;
  const universe = [...new Set([...POPULAR, ...THEMES.flatMap((t) => t.symbols)])];
  const [idx, lq] = await Promise.all([
    indexQuotes().catch(() => []),
    lightQuotes(universe).catch(() => [] as LightQuote[]),
  ]);
  const lOf = new Map(lq.map((q) => [q.symbol, q]));
  const th = THEMES.find((t) => t.key === theme);

  return (
    <div className="wrap disc">
      {idx.length > 0 && (
        <div className="idx" aria-label="Indices">
          {idx.map((i) => <span key={i.name}><b>{i.name}</b> {i.currency ? money(i.price, i.currency).replace(/,\d+/, "") : i.price.toLocaleString("fr-FR", { maximumFractionDigits: 0 })} <em className={tone(i.changePct)}>{pct(i.changePct, 2)}</em></span>)}
        </div>
      )}
      <div className="disc-hd">
        <h1>Découvrir</h1>
        <SearchBox id="search-explorer" placeholder="Rechercher une action ou un ETF" />
      </div>

      {th && (
        <section className="block">
          <div className="phd"><h2>Thème : {th.name}</h2><Link href="/explorer">Fermer</Link></div>
          <div className="qgrid">{th.symbols.map((s) => lOf.get(s)).filter((q): q is LightQuote => !!q).map((q) => <QCard key={q.symbol} q={q} />)}</div>
        </section>
      )}

      <Suspense fallback={<div className="mini3" aria-busy="true" />}><MiniPicks premium={premium} /></Suspense>

      {lq.length > 0 && (
        <section className="block">
          <div className="phd"><h2>Tendances du jour</h2></div>
          <Trending items={lq} />
        </section>
      )}

      <section className="block">
        <div className="phd"><h2>Thèmes d&apos;investissement</h2></div>
        <nav className="chips">{THEMES.map((t) => <Link key={t.key} href={`/explorer?theme=${t.key}`} aria-current={theme === t.key ? "page" : undefined}>{t.name}</Link>)}</nav>
      </section>

      {lq.length > 0 && (
        <section className="block">
          <div className="phd"><h2>Les plus suivies</h2></div>
          <div className="qgrid">{POPULAR.map((s) => lOf.get(s)).filter((q): q is LightQuote => !!q).map((q) => <QCard key={q.symbol} q={q} />)}</div>
        </section>
      )}

      <Suspense fallback={<section className="block"><div className="phd" id="univers"><h2>Toutes les entreprises analysées</h2></div><p className="mute">Analyse des comptes en cours…</p></section>}><Univers secteur={secteur} tout={tout} /></Suspense>
    </div>
  );
}

/** En haut de Découvrir (ordinateur et téléphone) : les 3 picks en 3 petites cartes côte à côte. Rien n'est envoyé aux comptes gratuits. */
async function MiniPicks({ premium }: { premium: boolean }) {
  const [year, picks, exists] = premium
    ? await Promise.all([yearPick(), allPicks().then((r) => r.filter((x) => x.fresh)), Promise.resolve(true)])
    : [null, [] as Awaited<ReturnType<typeof allPicks>>, await hasYearPick()];
  const day = picks[0];
  // Comptes gratuits : on montre qu'il y a un pick et un objectif derrière, flouté. Le contenu flouté est factice : aucune donnée réelle n'est envoyée.
  const lock = (k: string) => (
    <Link href="/abonnement" className="mini mini-lock"><span className="mini-k">{k}</span><i className="mini-dot" /><b className="mini-blur" aria-hidden>XXXX</b><small>Débloquer</small><span className="mini-obj">Objectif : <span className="mini-blur" aria-hidden>+00 %</span></span></Link>
  );
  const perf = (v: number) => <small className={tone(v)}>{pct(v)}</small>;
  const goal = (entry?: number | null, target?: number | null) => (entry && target ? target / entry - 1 : null);
  const obj = (v: number | null, label = "Objectif") => v != null && <span className="mini-obj">{label} : <b className={tone(v)}>{pct(v)}</b></span>;
  const weekGoals = picks.map((c) => goal(c.entryPrice, c.targetPrice)).filter((v): v is number => v != null);
  const weekGoal = weekGoals.length ? weekGoals.reduce((a, b) => a + b, 0) / weekGoals.length : null;
  const DAY = "Stock Pick du jour", WEEK = "Stock Pick de la semaine";
  return (
    <div className="mini3">
      {!premium ? (exists ? lock(`Top pick ${PICK_YEAR}`) : <div className="mini"><span className="mini-k">Top pick {PICK_YEAR}</span><i className="mini-dot" /><b>Bientôt</b><small>dévoilé</small></div>)
        : year ? (
          <Link href={`/actions/${encodeURIComponent(year.symbol)}?onglet=analyse`} className="mini"><span className="mini-k">Top pick {PICK_YEAR}</span><Logo symbol={year.symbol} name={year.name} src={year.logo} size={28} /><b>{year.symbol.split(".")[0]}</b>{year.entryPrice ? perf(year.price / year.entryPrice - 1) : <small>Conviction</small>}{obj(goal(year.entryPrice, year.targetPrice))}</Link>
        ) : <div className="mini"><span className="mini-k">Top pick {PICK_YEAR}</span><i className="mini-dot" /><b>Bientôt</b><small>dévoilé</small></div>}
      {!premium ? lock(DAY) : day ? (
        <Link href={`/actions/${encodeURIComponent(day.symbol)}?onglet=analyse`} className="mini"><span className="mini-k">{DAY}</span><Logo symbol={day.symbol} name={day.name} src={market.logo(day.symbol)} size={28} /><b>{day.symbol.split(".")[0]}</b>{perf(day.perf)}{obj(goal(day.entryPrice, day.targetPrice))}</Link>
      ) : <div className="mini"><span className="mini-k">{DAY}</span><i className="mini-dot" /><b>À 9 h</b><small>chaque jour</small></div>}
      {!premium ? lock(WEEK) : (
        <Link href="/stock-picks" className="mini"><span className="mini-k">{WEEK}</span><span className="mini-stack">{picks.slice(0, 3).map((c) => <Logo key={c.id} symbol={c.symbol} name={c.name} src={market.logo(c.symbol)} size={22} />)}{!picks.length && <i className="mini-dot" />}</span><b>{picks.length} picks</b><small>Tout voir</small>{obj(weekGoal, "Objectif moyen")}</Link>
      )}
    </div>
  );
}

/** En haut de Découvrir : notre #1 stock pick de l'année, puis le stock pick de la semaine. Floutés (sans données) pour les comptes gratuits. */
async function Picks({ premium }: { premium: boolean }) {
  const title = `Notre #1 stock pick for ${PICK_YEAR}`;
  const [year, day, exists] = premium
    ? await Promise.all([yearPick(), allPicks().then((r) => r.find((x) => x.fresh) ?? null), Promise.resolve(true)])
    : [null, null, await hasYearPick()];
  return (
    <section className="block picks">
      {premium && !year || !premium && !exists
        ? <div className="pf big soon"><span className="pf-k">{title}</span><b>Dévoilé très bientôt.</b><p className="mute">Notre plus forte conviction pour {PICK_YEAR}, avec sa thèse complète et son objectif de cours.</p></div>
        : <PickFeature big kicker={title} pick={year} locked={!premium} />}
      <PickFeature kicker="Le stock pick du jour" locked={!premium || !day} href={day ? `/actions/${encodeURIComponent(day.symbol)}?onglet=analyse` : undefined}
        pick={day && { symbol: day.symbol, name: day.name, logo: market.logo(day.symbol), title: day.title, thesis: day.thesis, price: day.now, currency: day.currency, entryPrice: day.entryPrice, targetPrice: day.targetPrice, since: day.createdAt, fromCall: true }} />
    </section>
  );
}

const screenOnce = cache(() => screen().catch(() => [] as Pick[]));

/** Les 7 top picks de la semaine : la même liste que sur le tableau de bord et la page Stock Picks. Cachés pour les comptes gratuits. */
async function TopPicks({ premium }: { premium: boolean }) {
  const week = premium ? (await allPicks()).filter((r) => r.fresh) : [];
  return (
    <section className="block tp-week">
      <div className="phd"><h2>Top picks de la semaine</h2><Link href="/stock-picks">Tous nos stock picks</Link></div>
      {!premium ? (
        // Tuiles leurres floutées (aucune donnée réelle), offre Premium par-dessus.
        <div className="tp-lockrow">
          <div className="hscroll" aria-hidden="true">
            {["Entreprise mystère", "Pépite européenne", "Mid-cap de croissance", "Pure player", "Leader de niche", "Champion caché", "Conviction 2027"].map((n, i) => (
              <div className="tp tp-fake" key={n}>
                <span className="tp-tag">{i === 0 ? "Pick du jour" : "Cette semaine"}</span>
                <span className="tp-h"><i className="blist-logo" /><span><b>{n}</b><small>XXXX.XX</small></span></span>
                <p>Chiffre d&apos;affaires +00 % par an sur 3 ans, marges en hausse</p>
                <span className="tp-f"><span>00,00 $ <em className="up">+00 %</em></span></span>
              </div>
            ))}
          </div>
          <div className="tp-over"><span className="plock-tag">PREMIUM</span><b>Nos {WEEK_COUNT} top picks de la semaine</b><Link className="pill-btn dark" href="/abonnement">Débloquer pour {euro(PREMIUM.daily)} / jour</Link></div>
        </div>
      ) : (
        <div className="hscroll">
          {week.map((c, i) => (
            <Link key={c.id} href={`/actions/${encodeURIComponent(c.symbol)}?onglet=analyse`} className="tp">
              <span className="tp-tag">{i === 0 ? "Pick du jour" : c.createdAt.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "short", timeZone: "Asia/Dubai" })}</span>
              <span className="tp-h"><Logo symbol={c.symbol} name={c.name} src={market.logo(c.symbol)} size={40} /><span><b>{c.name}</b><small>{c.symbol}</small></span></span>
              <p>{c.title}</p>
              <span className="tp-f"><span>{money(c.now, c.currency)} <em className={tone(c.perf)}>{pct(c.perf)}</em><small> depuis le pick</small></span>{c.targetPrice && <small>Objectif {money(c.targetPrice, c.currency)}</small>}</span>
            </Link>
          ))}
          {!week.length && <p className="mute">Les top picks de la semaine apparaîtront ici.</p>}
        </div>
      )}
    </section>
  );
}

async function Univers({ secteur, tout }: { secteur?: string; tout?: string }) {
  const all = await screenOnce();
  const sectors = [...new Set(all.map((p) => p.sector))].sort();
  const inSector = all.filter((p) => !secteur || p.sector === secteur);
  const interesting = inSector.filter((p) => p.score >= 50);
  const others = inSector.filter((p) => p.score < 50);
  const qs = (o: Record<string, string | undefined>) => "?" + new URLSearchParams(Object.entries({ secteur, tout, ...o }).filter(([, v]) => v != null && v !== "") as [string, string][]).toString();
  return (
    <>
      <section className="block">
        <div className="phd" id="univers"><h2>Toutes les entreprises analysées</h2><span className="mute sm">{interesting.length} entreprise{interesting.length > 1 ? "s" : ""} sur {all.length} analysées</span></div>
        <p className="mute sm" style={{ margin: "-6px 0 16px" }}>Mid-caps américaines de croissance, passées au crible avec leurs comptes officiels (SEC). Les sociétés européennes rejoindront l&apos;analyse avec la source de données complète.</p>
        <nav className="chips" aria-label="Secteur" style={{ marginBottom: 20 }}>
          <Link href={qs({ secteur: "" }) + "#univers"} aria-current={!secteur ? "page" : undefined}>Tous les secteurs</Link>
          {sectors.map((s) => <Link key={s} href={qs({ secteur: s }) + "#univers"} aria-current={secteur === s ? "page" : undefined}>{s}</Link>)}
        </nav>
        {interesting.length ? <div className="cards">{interesting.map((p) => <PickCard key={p.symbol} p={p} />)}</div>
          : <p className="panel mute">Aucune entreprise de ce secteur ne ressort de la méthode aujourd&apos;hui.</p>}
      </section>

      {others.length > 0 && (
        <section className="block">
          <div className="phd"><h2>Le reste de l&apos;univers</h2>{tout ? <Link href={qs({ tout: "" })}>Masquer</Link> : <Link href={qs({ tout: "1" })}>Afficher les {others.length} autres</Link>}</div>
          {tout ? <div className="cards">{others.map((p) => <PickCard key={p.symbol} p={p} />)}</div>
            : <p className="mute">Ces entreprises ne remplissent pas encore assez de critères (croissance, marges, cash-flow, dilution, taille).</p>}
        </section>
      )}
    </>
  );
}
