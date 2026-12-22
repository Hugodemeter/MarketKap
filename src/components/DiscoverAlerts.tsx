import Link from "next/link";
import { yearPick } from "@/lib/toppick";
import { allPicks } from "@/lib/picks";
import { PAST_ALERTS } from "@/lib/alerts";
import { PICK_YEAR, PREMIUM, euro } from "@/lib/offers";
import { pct, tone } from "@/lib/format";

const TZ = "Asia/Dubai";
const goal = (entry?: number | null, target?: number | null) => (entry && target ? target / entry - 1 : null);
const analyse = (s: string) => `/actions/${encodeURIComponent(s)}?onglet=analyse`;

function when(d: Date) {
  const day = (x: Date) => x.toLocaleDateString("fr-FR", { timeZone: TZ });
  if (day(d) === day(new Date())) return "Aujourd'hui";
  if (day(d) === day(new Date(Date.now() - 86_400_000))) return "Hier";
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: TZ });
}

/** Carte d'alerte, même style que les notifications du hero de l'accueil. Sans `code` : alerte réservée, floutée. */
function AlertCard({ code, date, gain, dir = "up", href }: { code?: string; date: string; gain?: string; dir?: string; href: string }) {
  return (
    <Link href={href} className="dx-al">
      <img src="/brand/mk-logo.png" alt="" width={38} height={38} />
      <span className="dx-al-b">
        <span className="dx-al-h"><span>MarketKap</span><span>{date}</span></span>
        <span className="dx-al-t">Alerte d&apos;achat : {code ? <b>{code}</b> : <><b className="dx-blur" aria-hidden="true">XXXX</b><span className="dx-sr">réservée aux membres Premium</span></>}</span>
      </span>
      {gain && <span className={`dx-al-g ${dir}`}>{gain}</span>}
    </Link>
  );
}

/**
 * Nos dernières alertes, en haut de Découvrir : l'alerte du jour, la top alerte de l'année, puis deux alertes passées.
 * Comptes gratuits : le symbole des alertes en cours n'est jamais envoyé, seuls la performance et l'objectif sont lisibles.
 */
export async function DiscoverAlerts({ premium, advisor = false }: { premium: boolean; advisor?: boolean }) {
  const [year, picks] = await Promise.all([yearPick().catch(() => null), allPicks().then((r) => r.filter((x) => x.fresh)).catch(() => [])]);
  const day = picks[0];
  const target = day ? goal(day.entryPrice, day.targetPrice) : null;
  // Une seule carte si l'alerte du jour est aussi la top alerte de l'année.
  const top = year && year.symbol !== day?.symbol ? year : null;
  const topPerf = top?.entryPrice ? top.price / top.entryPrice - 1 : null;
  const code = (s: string) => (premium ? s.split(".")[0] : undefined);
  const link = (s: string) => (premium ? analyse(s) : "/abonnement");

  return (
    <>
      <div className="dx-row" role="group" aria-label="Nos dernières alertes">
        {day && <AlertCard code={code(day.symbol)} date={when(day.createdAt)} gain={pct(day.perf)} dir={tone(day.perf)} href={link(day.symbol)} />}
        {top && <AlertCard code={code(top.symbol)} date={`Top ${PICK_YEAR}`} gain={topPerf != null ? pct(topPerf) : undefined} dir={tone(topPerf)} href={link(top.symbol)} />}
        {[...PAST_ALERTS].reverse().map((a) => <AlertCard key={a.code} code={a.code} date={a.date} gain={a.gain} href={`/actions/${a.symbol}`} />)}
      </div>
      <div className="dx-act">
        {target != null ? <span className="dx-ob">Objectif du jour <b className={tone(target)}>{pct(target)}</b></span>
          : advisor && day ? <Link className="dx-ob" href={analyse(day.symbol)}>Fixer l&apos;objectif →</Link>
          : <span className="dx-ob">Une alerte chaque jour</span>}
        {!premium ? <Link className="dx-btn" href="/abonnement">Débloquer · {euro(PREMIUM.daily)} / jour<i aria-hidden="true">→</i></Link>
          : day ? <Link className="dx-btn" href={analyse(day.symbol)}>Voir l&apos;analyse<i aria-hidden="true">→</i></Link>
          : <Link className="dx-btn" href="/stock-picks">Toutes les alertes<i aria-hidden="true">→</i></Link>}
      </div>
    </>
  );
}

/** Notre dernière alerte seule (accueil sur téléphone). Mêmes règles : le symbole n'est jamais envoyé à un compte gratuit. */
export async function LastAlert({ premium }: { premium: boolean }) {
  const [day] = await allPicks().then((r) => r.filter((x) => x.fresh)).catch(() => []);
  if (day) return <AlertCard code={premium ? day.symbol.split(".")[0] : undefined} date={when(day.createdAt)} gain={pct(day.perf)} dir={tone(day.perf)} href={premium ? analyse(day.symbol) : "/abonnement"} />;
  const past = PAST_ALERTS[PAST_ALERTS.length - 1];
  return <AlertCard code={past.code} date={past.date} gain={past.gain} href={`/actions/${past.symbol}`} />;
}
