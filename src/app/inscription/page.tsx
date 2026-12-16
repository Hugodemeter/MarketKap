import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { AuthForm } from "@/components/AuthForm";

export const metadata = { title: "Créer un compte" };
export default async function Page() {
  if (await getUser()) redirect("/tableau-de-bord");
  return <section><AuthForm mode="signup" /></section>;
}
