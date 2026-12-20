"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";

/** Menu mobile du site public : se ferme dès qu'on choisit une entrée ou qu'on touche ailleurs. */
export default function PublicMenu() {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (e: Event) => {
      const d = ref.current;
      if (d?.open && !d.contains(e.target as Node)) d.open = false;
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);
  const shut = () => { if (ref.current) ref.current.open = false; };
  return (
    <details className="pmenu" ref={ref}>
      <summary>Menu</summary>
      <div onClick={(e) => { if ((e.target as HTMLElement).closest("a")) shut(); }}>
        <a href="/#actions">Actions</a><a href="/#offres">Offres</a><a href="/#comment">Comment ça marche</a><a href="/#avis">Avis</a><Link href="/connexion">Connexion</Link>
      </div>
    </details>
  );
}
