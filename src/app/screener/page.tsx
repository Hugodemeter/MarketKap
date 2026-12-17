import { redirect } from "next/navigation";

/** Pas d'interface pour le screener pour l'instant (le moteur tourne en arrière-plan). */
export default function ScreenerPage() {
  redirect("/explorer");
}
