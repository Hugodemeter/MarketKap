import Link from "next/link";
import { yearPick } from "@/lib/toppick";
import { allPicks } from "@/lib/picks";
import { PICK_YEAR } from "@/lib/offers";
import { market } from "@/lib/market";
import { pct, tone } from "@/lib/format";
import { Logo } from "@/components/Logo";

const goal = (entry?: number | null, target?: number | null) => (entry && target ? target / entry - 1 : null);
const DAY = "Stock Pick du jour", WEEK = "Stock Pick de la semaine";

/**
 * Les 3 picks (top pick de l'année, pick du jour, picks de la semaine) en 3 petites cartes côte à côte.
 * Utilisé sur Découvrir et Stock Picks. Comptes gratuits : nom et logo floutés (rien de réel envoyé),
 * mais l'objectif visé reste lisible pour donner envie (choix de Hugo, 17/12).
 */
export async function MiniPicks({ premium, advisor = false }: { premium: boolean; advisor?: boolean }) {
  const [year, picks] = await Promise.all([yearPick(), allPicks().then((r) => r.filter((x) => x.fresh))]);
  const day = picks[0];
  const weekGoals = picks.map((c) => goal(c.entryPrice, c.targetPrice)).filter((v): v is number => v != null);
  const weekGoal = weekGoals.length ? weekGoals.reduce((a, b) => a + b, 0) / weekGoals.length : null;

  const obj = (v: number | null, href: string | null, label = "Objectif") =>
    v != null ? <span className="mini-obj">{label} : <b className={tone(v)}>{pct(v)}</b></span>
      : advisor && href ? <Link href={href} className="mini-obj mini-fix">Fixer l&apos;objectif →</Link>
      : <span className="mini-obj">{label} : <span className="mute">non fixé</span></span>;
  const perf = (v: number) => <small className={tone(v)}>{pct(v)}</small>;
  const soon = (k: string, b: string, s: string) => <div className="mini"><span className="mini-k">{k}</span><i className="mini-dot" /><b>{b}</b><small>{s}</small></div>;
  const lock = (k: string, v: number | null, label = "Objectif") => (
    <Link href="/abonnement" className="mini mini-lock"><span className="mini-k">{k}</span><i className="mini-dot" /><b className="mini-blur" aria-hidden>XXXX</b><small>Débloquer</small>
      <span className="mini-obj">{label} : {v != null ? <b className={tone(v)}>{pct(v)}</b> : <span>réservé Premium</span>}</span></Link>
  );
  const analyse = (s: string) => `/actions/${encodeURIComponent(s)}?onglet=analyse`;

  return (
    <div className="mini3">
      {!year ? soon(`Top pick ${PICK_YEAR}`, "Bientôt", "dévoilé")
        : !premium ? lock(`Top pick ${PICK_YEAR}`, goal(year.entryPrice, year.targetPrice))
        : <div className="mini mini-wrap"><Link href={analyse(year.symbol)} className="mini-cover" aria-label={year.name} /><span className="mini-k">Top pick {PICK_YEAR}</span><Logo symbol={year.symbol} name={year.name} src={year.logo} size={28} /><b>{year.symbol.split(".")[0]}</b>{year.entryPrice ? perf(year.price / year.entryPrice - 1) : <small>Conviction</small>}{obj(goal(year.entryPrice, year.targetPrice), analyse(year.symbol))}</div>}
      {!day ? soon(DAY, "À 9 h", "chaque jour")
        : !premium ? lock(DAY, goal(day.entryPrice, day.targetPrice))
        : <div className="mini mini-wrap"><Link href={analyse(day.symbol)} className="mini-cover" aria-label={day.name} /><span className="mini-k">{DAY}</span><Logo symbol={day.symbol} name={day.name} src={market.logo(day.symbol)} size={28} /><b>{day.symbol.split(".")[0]}</b>{perf(day.perf)}{obj(goal(day.entryPrice, day.targetPrice), analyse(day.symbol))}</div>}
      {!picks.length ? soon(WEEK, "Bientôt", "un pick par jour")
        : !premium ? lock(WEEK, weekGoal, "Objectif moyen")
        : <div className="mini mini-wrap"><Link href="/stock-picks?onglet=picks" className="mini-cover" aria-label={WEEK} /><span className="mini-k">{WEEK}</span><span className="mini-stack">{picks.slice(0, 3).map((c) => <Logo key={c.id} symbol={c.symbol} name={c.name} src={market.logo(c.symbol)} size={22} />)}</span><b>{picks.length} picks</b><small>Tout voir</small>{obj(weekGoal, advisor ? "/stock-picks?onglet=picks" : null, "Objectif moyen")}</div>}
    </div>
  );
}
