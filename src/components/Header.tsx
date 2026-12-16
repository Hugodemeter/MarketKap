import Link from "next/link";
import { getUser } from "@/lib/auth";
import { logout } from "@/lib/actions";
import { isAdvisor } from "@/lib/roles";
import { Icon } from "./Icon";
import { SearchBox } from "./SearchBox";
import { ThemeToggle } from "./ThemeToggle";

export async function Header() {
  const user = await getUser();
  return (
    <header className="topbar">
      <SearchBox placeholder="Rechercher une action…" />
      <div className="tb-right">
        <ThemeToggle />
        {user ? (
          <>
            <div className="who">
              <span className="avatar" aria-hidden="true">{user.name.slice(0, 1).toUpperCase()}</span>
              <span><b>{user.name}</b><small>{isAdvisor(user) ? "Conseiller" : "Client"}</small></span>
            </div>
            <form action={logout}><button className="iconbtn" aria-label="Déconnexion" title="Déconnexion"><Icon name="logout" /></button></form>
          </>
        ) : (
          <>
            <Link className="btn ghost" href="/connexion">Connexion</Link>
            <Link className="btn acc" href="/inscription">Créer un compte</Link>
          </>
        )}
      </div>
    </header>
  );
}
