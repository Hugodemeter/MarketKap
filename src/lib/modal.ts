/** Ouvre une fenêtre sans mettre le focus sur son premier bouton : sur iPhone, Safari l'entourait d'un contour bleu. */
export function openModal(d: HTMLDialogElement | null) {
  if (!d || d.open) return;
  d.tabIndex = -1;
  d.showModal();
  d.focus({ preventScroll: true });
}

/** Après un enregistrement : ferme la fenêtre et, sur téléphone, revient en haut de la page. */
export function closeToTop(d: HTMLDialogElement | null) {
  d?.close();
  if (!window.matchMedia("(max-width:760px)").matches) return;
  const top = () => window.scrollTo(0, 0);
  top();
  // Safari redéplace la page quand le clavier se range : on y revient une fois l'animation finie.
  setTimeout(top, 350);
}
