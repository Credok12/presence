import type { Metadata } from "next";
import Link from "next/link";
import { asc, desc, ne } from "drizzle-orm";
import { AccountForm } from "@/components/account-form";
import { Face, Head, Search } from "@/components/ui";
import { db } from "@/db";
import { users } from "@/db/schema";
import { courseList, promotionList } from "@/lib/admin";
import { requireAdmin } from "@/lib/session";
import { plain, plural } from "@/lib/text";

export const metadata: Metadata = { title: "Profs et CP" };

export default async function AccountsPage({ searchParams }: { searchParams: Promise<{ role?: string; q?: string }> }) {
  await requireAdmin();
  const { role, q } = await searchParams;
  const courses = courseList();
  const promotions = promotionList();
  const all = db().select({ id: users.id, name: users.name, login: users.login, role: users.role, active: users.active, promotionId: users.promotionId })
    .from(users).where(ne(users.role, "admin")).orderBy(desc(users.active), asc(users.name)).all();
  const n = (r: string) => all.filter((u) => u.role === r).length;
  const needle = plain(String(q ?? ""));
  const list = all.filter((u) => (role !== "prof" && role !== "cp") || u.role === role).filter((u) => !needle || plain(u.name).includes(needle) || u.login.includes(needle));
  const work = (u: (typeof all)[number]) => {
    if (u.role === "cp") return promotions.find((p) => p.id === u.promotionId)?.name ?? "Aucune promotion";
    const mine = courses.filter((c) => c.profId === u.id);
    if (!mine.length) return "Aucun cours";
    return mine.length > 2 ? `${mine[0].name} et ${mine.length - 1} autres` : mine.map((c) => c.name).join(", ");
  };
  const chip = (r: string | undefined, t: string) => <Link className="chip" href={`/admin/comptes${r ? `?role=${r}` : ""}`} aria-current={(role || undefined) === r ? "true" : undefined}>{t}</Link>;
  return (
    <>
      <Head title="Profs et CP" sub={`${plural(n("prof"), "prof")} et ${n("cp")} CP`} />
      <div className="row wrap between">
        <nav className="chips" aria-label="Rôle">{chip(undefined, `Tous ${all.length}`)}{chip("prof", `Profs ${n("prof")}`)}{chip("cp", `CP ${n("cp")}`)}</nav>
        <Search action="/admin/comptes" q={q} label="Nom ou téléphone" keep={{ role }} />
      </div>
      <div className="split">
        <section className="card flush">
          {list.length ? (
            <div className="scroll">
              <table className="table" style={{ minWidth: 620 }}>
                <thead><tr><th scope="col">Nom</th><th scope="col">Rôle</th><th scope="col">Cours ou promotion</th><th scope="col">Compte</th><th scope="col"><span className="sr">Actions</span></th></tr></thead>
                <tbody>
                  {list.map((u) => (
                    <tr key={u.id}>
                      <th scope="row"><span className="row"><Face name={u.name} />{u.name}</span></th>
                      <td><span className={`pill ${u.role}`}>{u.role === "cp" ? "CP" : "Prof"}</span></td>
                      <td>{work(u)}</td>
                      <td><span className="row" style={{ gap: 8 }}><span className={u.active ? "dot" : "dot off"} />{u.active ? "Actif" : "Désactivé"}</span></td>
                      <td className="end"><Link className="btn soft" href={`/admin/comptes/${u.id}`} aria-label={`Modifier ${u.name}`}>Modifier</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <div className="empty"><p>{all.length ? "Aucun compte ne correspond." : "Aucun compte pour le moment. Créez le premier à côté."}</p></div>}
        </section>
        <section className="card stack"><h2>Nouveau compte</h2><AccountForm courses={courses} promotions={promotions} /></section>
      </div>
    </>
  );
}
