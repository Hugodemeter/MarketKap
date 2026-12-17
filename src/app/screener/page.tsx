import { redirect } from "next/navigation";

/** L'ancienne page du screener : les filtres sont désormais dans Découvrir. */
export default function ScreenerPage() {
  redirect("/explorer#filtres");
}
