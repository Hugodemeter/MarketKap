import { redirect } from "next/navigation";

/** La Communauté a été remplacée par Ask Luke (Hugo, 19/12). Les messages restent en base. */
export default function Communaute() {
  redirect("/ask-luke");
}
