"use client";
import { useEffect, useState, type ReactNode } from "react";

/**
 * Section « Tout ce qu'il faut, rien de plus. » sur un seul écran.
 * Ordinateur : liste à gauche, aperçu de la fonctionnalité choisie à droite (défile seul jusqu'au premier clic).
 * Mobile : les mêmes éléments se glissent de gauche à droite.
 * Les fenêtres sont décoratives (aria-hidden) : le texte de gauche porte l'information.
 */
const ico = (d: string, s = 20) => (
  <svg viewBox="0 0 24 24" width={s} height={s} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: d }} />
);
const Lg = ({ s }: { s: string }) => <span className="fs-lg"><img src={`/img/logos/${s}.png`} alt="" width={36} height={36} loading="lazy" /></span>;

/* 1. Alertes : les deux alertes réelles du hero, et le pick du jour masqué. */
function Alerts() {
  return (
    <div className="fs-win dark">
      <div className="fs-hd"><b>Alertes</b><span className="fs-live"><i />En direct</span></div>
      <div className="fs-al new">
        <span className="fs-lg lock">{ico('<rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', 17)}</span>
        <div><span className="fs-tag">Stock pick du jour</span><strong className="fs-blur">Nom masqué</strong><small>Réservé aux membres</small></div>
        <em className="fs-now">Aujourd&apos;hui</em>
      </div>
      {[["PANW", "Palo Alto Networks", "28 avril", "+169 %"], ["FTNT", "Fortinet", "22 novembre", "+59 %"]].map(([c, n, d, g]) => (
        <div className="fs-al" key={c}>
          <Lg s={c} />
          <div><span className="fs-tag buy">Achat</span><strong>{n}</strong><small>{d}</small></div>
          <em className="fs-up">{g}<small>depuis l&apos;alerte</small></em>
        </div>
      ))}
    </div>
  );
}

/* 2. Portefeuille d'exemple : valeur 24 860 €, coût 22 761 €. */
const CURVE = [0, 5, 3, 9, 14, 11, 16, 13, 8, 12, 19, 23, 20, 27, 31, 28, 24, 30, 37, 41, 38, 45, 43, 50, 55, 51, 58, 64, 61, 68];
function Portfolio() {
  const pts = CURVE.map((y, i) => `${((i * 540) / (CURVE.length - 1)).toFixed(1)},${(96 - y * 1.25).toFixed(1)}`).join(" L");
  const pos: [string, string, string, string, string, boolean?][] = [
    ["NVDA", "NVIDIA", "32 %", "7 955 €", "+18,4 %"], ["ASML", "ASML Holding", "26 %", "6 464 €", "+9,6 %"],
    ["MC.PA", "LVMH", "22 %", "5 469 €", "−4,2 %", true], ["SU.PA", "Schneider Electric", "20 %", "4 972 €", "+12,1 %"],
  ];
  return (
    <div className="fs-win">
      <div className="fs-val">
        <div><span className="fs-lab">Valeur du portefeuille</span><div className="fs-big">24 860 €</div><span className="fs-up">+9,2 %</span> <span className="fs-lab">depuis l&apos;achat</span></div>
        <div className="fs-per"><span>1M</span><span>YTD</span><span className="on">1A</span><span>Max</span></div>
      </div>
      <svg className="fs-curve" viewBox="0 0 540 104" preserveAspectRatio="none"><defs><linearGradient id="fsg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#0E2EFF" stopOpacity=".16" /><stop offset="1" stopColor="#0E2EFF" stopOpacity="0" /></linearGradient></defs><path d={`M${pts} L540,104 L0,104Z`} fill="url(#fsg)" /><path d={`M${pts}`} fill="none" stroke="#0E2EFF" strokeWidth="1.8" vectorEffect="non-scaling-stroke" /></svg>
      <div className="fs-pos">
        {pos.map(([s, n, w, v, p, dn]) => (
          <div key={s}><Lg s={s} /><strong>{n}</strong><span className="fs-bar"><i style={{ width: w.replace(" ", "") }} /></span><span className="fs-w">{w}</span><span className="fs-v">{v}</span><span className={dn ? "fs-dn" : "fs-up"}>{p}</span></div>
        ))}
      </div>
    </div>
  );
}

/* 3. Fiche entreprise : chiffres publiés par NVIDIA (exercices clos fin janvier). */
function Company() {
  const rev: [string, number, string][] = [["2022", 26.9, "26,9"], ["2023", 27, "27,0"], ["2024", 60.9, "60,9"], ["2025", 130.5, "130,5"], ["2026", 215.9, "215,9"]];
  return (
    <div className="fs-win">
      <div className="fs-co"><Lg s="NVDA" /><div><strong>NVIDIA</strong><small>NVDA · Nasdaq · Semi-conducteurs</small></div></div>
      <div className="fs-tabs"><span>Aperçu</span><span className="on">Finances</span><span>Ratios</span><span>DCF</span><span>Actualités</span></div>
      <div className="fs-fin">
        <div>
          <span className="fs-lab">Chiffre d&apos;affaires en Md$, exercices clos en janvier</span>
          <div className="fs-bars">{rev.map(([y, v, l], i) => <div key={y} className={i === rev.length - 1 ? "on" : ""}><b>{l}</b><i style={{ height: `${(v / 215.9) * 138}px` }} /><span>{y}</span></div>)}</div>
        </div>
        <dl>
          <div><dt>Croissance du CA</dt><dd>+65 %</dd></div>
          <div><dt>Marge brute</dt><dd>71,1 %</dd></div>
          <div><dt>Marge nette</dt><dd>55,6 %</dd></div>
          <div><dt>Résultat net</dt><dd>120,1 Md$</dd></div>
        </dl>
      </div>
    </div>
  );
}

/* 4. « Pourquoi ça bouge aujourd'hui » (bouton Résumé), sur le même portefeuille d'exemple. */
function Optimise() {
  const l: [string, string, string, string, string, string, boolean?][] = [
    ["NVDA", "NVIDIA", "+2,1 %", "+164 €", "Suit son secteur", "Les semi-conducteurs montent dans leur ensemble."],
    ["MC.PA", "LVMH", "−1,8 %", "−100 €", "Mouvement propre", "Baisse plus que le CAC 40 : à regarder de près.", true],
    ["ASML", "ASML Holding", "+1,4 %", "+89 €", "Suit son secteur", "Même tendance que les autres valeurs du secteur."],
  ];
  return (
    <div className="fs-win">
      <div className="fs-hd"><b>Pourquoi ça bouge aujourd&apos;hui</b></div>
      <p className="fs-sum">Tes positions font <span className="fs-up">+0,68 % (+168 €)</span> sur la séance.</p>
      {l.map(([s, n, p, e, t, w, dn]) => (
        <div className="fs-why" key={s}>
          <Lg s={s} />
          <div><strong>{n}</strong> <span className={`fs-chip${dn ? " k" : ""}`}>{t}</span><p>{w}</p></div>
          <em className={dn ? "fs-dn" : "fs-up"}>{p}<small>{e}</small></em>
        </div>
      ))}
    </div>
  );
}

/* 5. Ask Luke : ton pédagogique, sans consigne d'achat ou de vente. */
function Luke() {
  return (
    <div className="fs-win dark fs-chat">
      <div className="fs-hd"><span className="fs-luke"><img src="/brand/mk-logo.png" alt="" width={34} height={34} /><b>Ask Luke</b></span><span className="fs-live"><i />24h/24</span></div>
      <p className="me">Est-ce que mon portefeuille est assez diversifié ?</p>
      <div className="ai">
        <p>Pas encore. Tu as 4 lignes et la tech pèse 58 % du total. Notre méthode vise 8 à 10 lignes, idéalement une par secteur.</p>
        <div className="fs-split"><i style={{ width: "58%" }} /><i style={{ width: "22%" }} /><i style={{ width: "20%" }} /></div>
        <div className="fs-leg"><span>Tech 58 %</span><span>Luxe 22 %</span><span>Industrie 20 %</span></div>
      </div>
      <div className="fs-in"><span>Écris ta question à Luke</span><i>{ico('<path d="M5 12h14M13 6l6 6-6 6"/>', 17)}</i></div>
    </div>
  );
}

export type Feature = { icon: string; title: ReactNode; text: string; vip?: boolean };

const SHOTS = [Alerts, Portfolio, Company, Optimise, Luke];

export function FeatureShots({ items }: { items: Feature[] }) {
  const [on, setOn] = useState(0);
  const [auto, setAuto] = useState(true);
  const [hover, setHover] = useState(false);
  useEffect(() => {
    if (!auto || hover || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setOn((i) => (i + 1) % items.length), 5000);
    return () => clearInterval(t);
  }, [auto, hover, items.length]);

  return (
    <>
      <div className="fs" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
        {items.map((f, i) => {
          const Shot = SHOTS[i];
          return (
            <div className={`fs-item${i === on ? " on" : ""}`} key={i}>
              <div className="fs-txt">
                <h3><button type="button" aria-expanded={i === on} onClick={() => { setOn(i); setAuto(false); }}><span className="fs-ic">{ico(f.icon)}</span><span>{f.title}</span>{f.vip && <span className="lh-vip">VIP</span>}</button></h3>
                <div className="fs-more"><p>{f.text}</p></div>
              </div>
              <div className="fs-stage" aria-hidden="true"><Shot /></div>
            </div>
          );
        })}
      </div>
      <p className="lh-swipe">Glisse pour voir les 5 fonctionnalités</p>
      <p className="lh-note">Portefeuille d&apos;exemple, chiffres donnés à titre d&apos;illustration. Les performances passées ne préjugent pas des performances futures.</p>
    </>
  );
}
