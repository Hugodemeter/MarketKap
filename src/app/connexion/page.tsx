import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { AuthForm } from "@/components/AuthForm";

export const metadata = { title: "Connexion" };
export default async function Page() {
  if (await getUser()) redirect("/tableau-de-bord");
  return <section><AuthForm mode="login" /></section>;
}
