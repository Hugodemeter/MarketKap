import Link from "next/link";
export default function NotFound() {
  return <section className="band empty"><h1>Action introuvable</h1><p className="mute">Vérifiez le symbole ou utilisez la recherche.</p><Link className="btn" href="/actions">Voir les actions</Link></section>;
}
