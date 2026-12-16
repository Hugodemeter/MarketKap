"use client";
import { Icon } from "./Icon";

/** Bascule thème sombre / clair, mémorisée dans le navigateur. */
export function ThemeToggle() {
  const flip = () => {
    const el = document.documentElement;
    const next = el.dataset.theme === "light" ? "dark" : "light";
    el.dataset.theme = next;
    try { localStorage.setItem("mk.theme", next); } catch {}
  };
  return (
    <button className="iconbtn" onClick={flip} aria-label="Changer de thème" title="Thème clair / sombre">
      <span className="only-dark"><Icon name="sun" /></span><span className="only-light"><Icon name="moon" /></span>
    </button>
  );
}
