import { logout } from "@/actions/auth";
import type { SessionUser } from "@/lib/session";
import { PasswordForm } from "./password-form";
import { Face } from "./ui";

const ROLE = { admin: "Administrateur", prof: "Prof", cp: "Chef de promotion" };

export function Profile({ user, logoutButton }: { user: SessionUser; logoutButton?: React.ReactNode }) {
  return (
    <div className="account">
      <section className="card row wrap between who">
        <div className="row"><Face name={user.name} large /><div className="tight"><span className="strong">{user.name}</span><span className="muted small">{ROLE[user.role]}, {user.login}</span></div></div>
        {logoutButton ?? <form action={logout}><button className="btn soft danger">Se déconnecter</button></form>}
      </section>
      <section className="card stack"><h2>Changer mon mot de passe</h2><PasswordForm /></section>
    </div>
  );
}
