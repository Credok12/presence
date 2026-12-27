import type { Metadata } from "next";
import { StudentForm } from "@/components/student-form";
import { Head } from "@/components/ui";
import { promotionList } from "@/lib/admin";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Ajouter un étudiant" };
export default async function NewStudentPage({ searchParams }: { searchParams: Promise<{ promo?: string }> }) {
  await requireAdmin();
  const { promo } = await searchParams;
  return (
    <>
      <Head title="Ajouter un étudiant" sub="Son QR Code sera créé tout de suite" />
      <section className="card" style={{ maxWidth: 520 }}><StudentForm promotions={promotionList()} promotionId={promo} /></section>
    </>
  );
}
