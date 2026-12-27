import { saveStudent } from "@/actions/students";
import { ActionForm } from "./action-form";
import { Field, Select } from "./ui";

type Props = {
  promotions: { id: string; name: string }[];
  student?: { id: string; name: string; matricule: string; promotionId: string };
  promotionId?: string;
};

export function StudentForm({ promotions, student, promotionId }: Props) {
  return (
    <ActionForm action={saveStudent.bind(null, student?.id ?? null)} submit={student ? "Enregistrer" : "Ajouter l’étudiant"}>
      <Field label="Nom complet" name="name" defaultValue={student?.name} maxLength={120} required />
      <Field label="Matricule" name="matricule" defaultValue={student?.matricule} maxLength={30} autoCapitalize="characters" required />
      <Select label="Promotion" name="promotionId" defaultValue={student?.promotionId ?? promotionId ?? ""} required>
        <option value="" disabled>Choisir</option>
        {promotions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </Select>
    </ActionForm>
  );
}
