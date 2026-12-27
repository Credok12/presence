import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { deleteStudent, renewQr, setStudentActive } from "@/actions/students";
import { ActionButton } from "@/components/action-form";
import { Icon } from "@/components/icon";
import { PhotoForm } from "@/components/photo-forms";
import { Qr } from "@/components/qr";
import { StudentForm } from "@/components/student-form";
import { Head, Meter } from "@/components/ui";
import { db } from "@/db";
import { studentPhotos, students } from "@/db/schema";
import { promotionList } from "@/lib/admin";
import { studentHistory } from "@/lib/history";
import { requireAdmin } from "@/lib/session";
import { plural } from "@/lib/text";
import { dayMonth } from "@/lib/time";

export const metadata: Metadata = { title: "Étudiant" };
export default async function StudentPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const s = db().select().from(students).where(eq(students.id, id)).get();
  if (!s) notFound();
  const photo = db().select({ version: studentPhotos.version }).from(studentPhotos).where(eq(studentPhotos.studentId, id)).get();
  const promotions = promotionList();
  const history = studentHistory(id);
  return (
    <>
      <Head title={s.name} sub={`${s.matricule}, ${promotions.find((p) => p.id === s.promotionId)?.name}${s.active ? "" : ", désactivé"}`}>
        <Link className="btn" href={`/admin/etudiants?promo=${s.promotionId}`}><Icon name="left" />Retour à la liste</Link>
      </Head>
      <div className="split">
        <div className="stack">
          <section className="card stack"><h2>Informations</h2><StudentForm promotions={promotions} student={s} /></section>
          <PhotoForm student={s} version={photo?.version ?? null} />
          <section className="card stack">
            <h2>Présences</h2>
            {history.length ? (
              <ul className="lines">
                {history.map((c) => (
                  <li key={c.id}>
                    <span className="tight grow">
                      <span className="strong">{c.course}</span>
                      <span className="muted small">{c.absent.length ? `${plural(c.absent.length, "absence")} sur ${plural(c.total, "séance")} : ${c.absent.slice(0, 8).map(dayMonth).join(", ")}${c.absent.length > 8 ? "…" : ""}` : `Aucune absence sur ${plural(c.total, "séance")}`}</span>
                    </span>
                    <Meter present={c.present} total={c.total} />
                  </li>
                ))}
              </ul>
            ) : <p className="muted">Aucune séance pour le moment.</p>}
          </section>
        </div>
        <div className="stack">
          <section className="card stack" style={{ alignItems: "center" }}>
            <Qr token={s.qrToken} label={`QR Code de ${s.name}`} size={200} />
            <div className="chips" style={{ justifyContent: "center" }}>
              <a className="btn go" href={`/admin/etudiants/${s.id}/qr`} download><Icon name="down" size={18} />Télécharger</a>
              <Link className="btn go" href={`/admin/planche?etudiant=${s.id}`}><Icon name="print" size={18} />Imprimer</Link>
            </div>
          </section>
          <section className="card stack">
            <h2>Autres actions</h2>
            <ActionButton action={renewQr.bind(null, s.id)} submit="Créer un nouveau QR Code" confirm="L’ancien QR Code ne marchera plus. Continuer ?" />
            <ActionButton key={String(s.active)} action={setStudentActive.bind(null, s.id, !s.active)} submit={s.active ? "Désactiver l’étudiant" : "Réactiver l’étudiant"} />
            <ActionButton action={deleteStudent.bind(null, s.id)} submit="Supprimer l’étudiant" button="btn soft danger" confirm={`Supprimer ${s.name} ? Cette action est définitive.`} />
          </section>
        </div>
      </div>
    </>
  );
}
