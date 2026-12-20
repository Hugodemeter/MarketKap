import { redirect } from "next/navigation";

/** « Notre portefeuille » vit désormais dans l'onglet « En portefeuille » de la page Stock Picks (fusion, Hugo 20/12). */
export default function NotrePortefeuille() {
  redirect("/stock-picks?onglet=portefeuille");
}
