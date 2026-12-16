import Link from "next/link";
import { getUser } from "@/lib/auth";
import { logout } from "@/lib/actions";
import { NavLinks } from "./NavLinks";
import { SearchBox } from "./SearchBox";

export async function Header() {
  const user = await getUser();
  return (
    <header className="top band">
      <div className="wrap">
        <Link className="logo" href="/"><i />Boussole</Link>
        <NavLinks loggedIn={!!user} />
        <SearchBox />
        {user ? (
          <form action={logout} className="user">
            <span>{user.name}</span>
            <button type="submit">Déconnexion</button>
          </form>
        ) : (
          <div className="user">
            <Link href="/connexion">Connexion</Link>
            <Link className="btn acc" href="/inscription">Créer un compte</Link>
          </div>
        )}
      </div>
    </header>
  );
}
