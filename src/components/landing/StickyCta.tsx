"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

/** Mobile : bouton « Obtenir l'accès » collé en bas, qui n'apparaît qu'une fois le bouton du haut sorti de l'écran ; avant, une bulle « Une question ? » mène à la FAQ. */
export function StickyCta() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    // En haut de page, l'en-tête se fond dans le fond (sans contour ni ombre) ; il réapparaît dès qu'on défile.
    const root = document.documentElement;
    const onScroll = () => root.classList.toggle("mk-scrolled", window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.removeEventListener("scroll", onScroll); root.classList.remove("mk-scrolled"); };
  }, []);
  useEffect(() => {
    const el = document.querySelector(".lh-hero .lh-cta");
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setShow(!e.isIntersecting && e.boundingClientRect.top < 0));
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <>
      <a className={`lh-help${show ? "" : " on"}`} href="#faq">Une question avant de t&apos;abonner ?<span aria-hidden="true">?</span></a>
      <div className={`lh-sticky${show ? " on" : ""}`}><Link className="lh-btn dark" href="/inscription">Obtenir l&apos;accès<span className="arr" aria-hidden="true">→</span></Link></div>
    </>
  );
}
