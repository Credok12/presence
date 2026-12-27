import { changePassword } from "@/actions/auth";
import { ActionForm } from "./action-form";
import { Field } from "./ui";

export function PasswordForm({ first }: { first?: boolean }) {
  return (
    <ActionForm action={changePassword} submit="Enregistrer le mot de passe" button={first ? "btn main big" : "btn main"}>
      {!first && <Field label="Mot de passe actuel" name="current" type="password" autoComplete="current-password" required />}
      <Field label="Nouveau mot de passe" name="password" type="password" autoComplete="new-password" minLength={8} required hint="Au moins 8 caractères." />
      <Field label="Répétez le mot de passe" name="again" type="password" autoComplete="new-password" required />
    </ActionForm>
  );
}
