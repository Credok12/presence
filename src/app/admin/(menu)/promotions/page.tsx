import type { Metadata } from "next";
import Link from "next/link";
import { chooseCp } from "@/actions/accounts";
import { deleteCourse, deletePromotion, saveCourse, savePromotion } from "@/actions/promotions";
import { ActionButton, ActionForm } from "@/components/action-form";
import { Icon } from "@/components/icon";
import { Field, Head, Select } from "@/components/ui";
import { accountList, courseList, promotionList } from "@/lib/admin";
import { requireAdmin } from "@/lib/session";
import { plural } from "@/lib/text";

export const metadata: Metadata = { title: "Promotions et cours" };
type Query = { p?: string; cours?: string; ajout?: string; modifier?: string };

export default async function PromotionsPage({ searchParams }: { searchParams: Promise<Query> }) {
  await requireAdmin();
  const { p, cours, ajout, modifier } = await searchParams;
  const promotions = promotionList();
  const current = promotions.find((x) => x.id === p) ?? promotions[0];
  const adding = ajout === "promotion" || !current;
  const courses = current ? courseList().filter((c) => c.promotionId === current.id) : [];
  const editing = courses.find((c) => c.id === cours);
  const back = current ? `/admin/promotions?p=${current.id}` : "/admin/promotions";
  const cps = accountList("cp");

  const promotionForm = (promo?: typeof current) => (
    <section className="card stack">
      <h2>{promo ? `Modifier ${promo.name}` : "Nouvelle promotion"}</h2>
      <ActionForm key={promo?.id ?? "new"} action={savePromotion.bind(null, promo?.id ?? null)} submit={promo ? "Enregistrer" : "Créer la promotion"} extra={current && <Link className="btn soft" href={back}>Annuler</Link>}>
        <Field label="Nom" name="name" defaultValue={promo?.name} placeholder="L1 Informatique" maxLength={80} required />
        <Field label="Faculté (facultatif)" name="faculty" defaultValue={promo?.faculty} maxLength={120} />
      </ActionForm>
      {promo && <ActionButton action={deletePromotion.bind(null, promo.id)} submit="Supprimer la promotion" button="btn soft danger" confirm={`Supprimer ${promo.name} ?`} />}
    </section>
  );
  const courseForm = (course?: (typeof courses)[number]) => (
    <section className="card stack">
      <h2>{course ? `Modifier ${course.name}` : `Nouveau cours de ${current!.name}`}</h2>
      <ActionForm key={course?.id ?? "new"} action={saveCourse.bind(null, current!.id, course?.id ?? null)} submit={course ? "Enregistrer" : "Ajouter le cours"} extra={<Link className="btn soft" href={back}>Annuler</Link>}>
        <Field label="Nom du cours" name="name" defaultValue={course?.name} maxLength={120} required />
        <Select label="Prof" name="profId" defaultValue={course?.profId ?? ""}>
          <option value="">Aucun pour le moment</option>
          {accountList("prof").map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </Select>
      </ActionForm>
      {course && <ActionButton action={deleteCourse.bind(null, current!.id, course.id)} submit="Supprimer le cours" button="btn soft danger" confirm={`Supprimer ${course.name} ?`} />}
    </section>
  );

  return (
    <>
      <Head title="Promotions et cours" sub={current ? [current.faculty, `Année ${current.year}`].filter(Boolean).join(", ") : "Commencez par créer une promotion"}>
        {!adding && <Link className="btn main" href="/admin/promotions?ajout=promotion"><Icon name="plus" />Nouvelle promotion</Link>}
      </Head>
      {!current ? <div style={{ maxWidth: 520 }}>{promotionForm()}</div> : (
        <div className="split left">
          <nav className="card tight" style={{ padding: 8 }} aria-label="Promotions">
            {promotions.map((x) => (
              <Link key={x.id} className="promo" href={`/admin/promotions?p=${x.id}`} aria-current={!adding && x.id === current.id ? "true" : undefined}>
                <span className="strong">{x.name}</span><span className="muted small">{plural(x.students, "étudiant")}</span>
              </Link>
            ))}
          </nav>
          <div className="stack">
            {adding ? promotionForm() : modifier ? promotionForm(current) : (
              <>
                <section className="card row wrap between" style={{ alignItems: "flex-end" }}>
                  <ActionForm key={current.id + (current.cp?.id ?? "")} action={chooseCp.bind(null, current.id)} className="cp-form" submit="Enregistrer" button="btn soft">
                    <Select label={`CP de ${current.name}`} name="userId" defaultValue={current.cp?.id ?? ""}>
                      <option value="">Aucun</option>
                      {cps.map((u) => { const other = promotions.find((x) => x.cp?.id === u.id && x.id !== current.id); return <option key={u.id} value={u.id}>{u.name}{other ? ` (CP de ${other.name})` : ""}</option>; })}
                    </Select>
                  </ActionForm>
                  <div className="chips">
                    <Link className="btn soft" href={`/admin/etudiants?promo=${current.id}`}>Voir les étudiants</Link>
                    <Link className="btn soft" href={`${back}&modifier=1`}>Modifier la promotion</Link>
                  </div>
                </section>
                {(editing || ajout === "cours") && courseForm(editing)}
                <section className="card flush">
                  <div className="row between" style={{ padding: "6px 20px 4px" }}><h2>Cours de {current.name}</h2><Link className="btn soft" href={`${back}&ajout=cours`}><Icon name="plus" size={18} />Ajouter un cours</Link></div>
                  {courses.length ? (
                    <div className="scroll">
                      <table className="table" style={{ minWidth: 520 }}>
                        <thead><tr><th scope="col">Cours</th><th scope="col">Prof</th><th scope="col"><span className="sr">Actions</span></th></tr></thead>
                        <tbody>
                          {courses.map((c) => (
                            <tr key={c.id}><th scope="row">{c.name}</th><td>{c.prof ?? <span className="pill warn">Aucun prof</span>}</td><td className="end"><Link className={c.profId ? "btn soft" : "btn go"} href={`${back}&cours=${c.id}`} aria-label={`Modifier ${c.name}`}>{c.profId ? "Modifier" : "Choisir un prof"}</Link></td></tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : <div className="empty"><p>Aucun cours pour le moment.</p></div>}
                </section>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
