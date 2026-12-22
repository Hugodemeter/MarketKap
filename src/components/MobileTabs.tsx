"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { Icon } from "./Icon";
import { NewPortfolioButton, PortfolioMenu } from "./PortfolioControls";

const TABS = [["aujourdhui", "Aujourd'hui"], ["positions", "Positions"], ["analyse", "Analyse"]] as const;

/** Onglets de l'accueil sur téléphone. L'onglet ouvert vit dans l'adresse (?onglet=) : changement instantané, sans aller-retour serveur. */
export function MobileTabs({ today, positions, analysis }: { today: React.ReactNode; positions: React.ReactNode; analysis: React.ReactNode }) {
  const params = useSearchParams();
  const asked = params.get("onglet");
  const tab = TABS.some(([k]) => k === asked) ? asked : "aujourdhui";
  const go = (k: string) => {
    const p = new URLSearchParams(params);
    if (k === "aujourdhui") p.delete("onglet"); else p.set("onglet", k);
    window.history.replaceState(null, "", `/tableau-de-bord${p.size ? `?${p}` : ""}`);
    window.scrollTo(0, 0);
  };
  return (
    <>
      <div className="mh-tabs" role="tablist" aria-label="Mon portefeuille">
        {TABS.map(([k, l]) => <button key={k} type="button" role="tab" id={`mh-t-${k}`} aria-controls={`mh-p-${k}`} aria-selected={tab === k} onClick={() => go(k)}>{l}</button>)}
      </div>
      {([["aujourdhui", today], ["positions", positions], ["analyse", analysis]] as const).map(([k, el]) => (
        <div key={k} role="tabpanel" id={`mh-p-${k}`} aria-labelledby={`mh-t-${k}`} hidden={tab !== k}>{el}</div>
      ))}
    </>
  );
}

/** Nom du portefeuille en haut de l'accueil : ouvre le choix, la création, le renommage et la suppression. */
export function PortfolioPicker({ portfolios, current }: { portfolios: { id: string; name: string }[]; current?: { id: string; name: string } }) {
  const ref = useRef<HTMLDialogElement>(null);
  const params = useSearchParams();
  const close = () => ref.current?.close();
  const href = (id?: string) => {
    const p = new URLSearchParams(params);
    if (id) p.set("pf", id); else p.delete("pf");
    return `/tableau-de-bord${p.size ? `?${p}` : ""}`;
  };
  const many = portfolios.length > 1;
  return (
    <>
      <button type="button" className="mh-pf" onClick={() => ref.current?.showModal()}><span>{current?.name ?? "Tous mes portefeuilles"}</span><Icon name="chev" size={18} /></button>
      <dialog ref={ref} className="modal ms" aria-label="Mes portefeuilles" onClick={(e) => { if (e.target === ref.current) close(); }}>
        <div className="modal-in">
          <button type="button" className="ms-grip" onClick={close} aria-label="Fermer" />
          <h2>Mes portefeuilles</h2>
          {many && <Link className="ms-ln" href={href()} onClick={close} aria-current={!current ? "true" : undefined}><span>Tous mes portefeuilles</span>{!current && <Icon name="check" size={20} />}</Link>}
          {portfolios.map((p) => <Link key={p.id} className="ms-ln" href={href(many ? p.id : undefined)} onClick={close} aria-current={current?.id === p.id ? "true" : undefined}><span>{p.name}</span>{current?.id === p.id && <Icon name="check" size={20} />}</Link>)}
          <div className="ms-pf">
            <NewPortfolioButton />
            {current && <PortfolioMenu id={current.id} name={current.name} />}
          </div>
        </div>
      </dialog>
    </>
  );
}

/** Sur téléphone, la page Portefeuille est réunie avec l'accueil : on y renvoie, sur l'onglet Positions. */
export function MobileToHome({ id }: { id?: string }) {
  const router = useRouter();
  useEffect(() => {
    if (window.matchMedia("(max-width:760px)").matches) router.replace(`/tableau-de-bord?${id ? `pf=${id}&` : ""}onglet=positions`);
  }, [router, id]);
  return null;
}
