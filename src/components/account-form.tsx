"use client";

import { useState } from "react";
import { createAccount, updateAccount } from "@/actions/accounts";
import { ActionForm } from "./action-form";
import { Field, Select } from "./ui";

type Course = { id: string; name: string; promotion: string; profId: string | null };
type Promo = { id: string; name: string; cp: { id: string; name: string } | null };
type Props = {
  courses: Course[];
  promotions: Promo[];
  account?: { id: string; name: string; login: string; role: "prof" | "cp"; promotionId: string | null };
};

export function AccountForm({ courses, promotions, account }: Props) {
  const [role, setRole] = useState(account?.role ?? "prof");
  // Seuls les cours libres ou déjà à lui : on ne prend pas le cours d'un autre prof.
  const free = courses.filter((c) => !c.profId || c.profId === account?.id);
  return (
    <ActionForm action={account ? updateAccount.bind(null, account.id) : createAccount} submit={account ? "Enregistrer" : "Créer le compte"} reset={!account}>
      {!account && (
        <div className="seg" role="radiogroup" aria-label="Rôle">
          {(["prof", "cp"] as const).map((r) => (
            <label key={r}><input type="radio" name="role" value={r} checked={role === r} onChange={() => setRole(r)} />{r === "prof" ? "Prof" : "CP"}</label>
          ))}
        </div>
      )}
      <Field label="Nom complet" name="name" defaultValue={account?.name} maxLength={120} autoComplete="off" required />
      <Field label="Téléphone ou e-mail" name="login" defaultValue={account?.login} autoComplete="off" autoCapitalize="none" required />
      {role === "prof" ? (
        <fieldset>
          <legend style={{ marginBottom: 9 }}>Ses cours</legend>
          {free.length ? (
            <div className="pick">
              {free.map((c) => (
                <label key={c.id}><input type="checkbox" name="courseId" value={c.id} defaultChecked={!!account && c.profId === account.id} />{c.name}<small>{c.promotion}</small></label>
              ))}
            </div>
          ) : (
            <p className="note">Aucun cours libre. Vous pourrez lui en donner un dans « Promotions et cours ».</p>
          )}
        </fieldset>
      ) : (
        <Select label="Sa promotion" name="promotionId" defaultValue={account?.promotionId ?? ""} required={!account}>
          <option value="" disabled={!account}>{account ? "Aucune" : "Choisir"}</option>
          {promotions.map((p) => <option key={p.id} value={p.id}>{p.name}{p.cp && p.cp.id !== account?.id ? ` (remplace ${p.cp.name})` : ""}</option>)}
        </Select>
      )}
      {!account && <p className="note">Un mot de passe provisoire s’affichera. Donnez-le à la personne, elle choisira le sien à la première connexion.</p>}
    </ActionForm>
  );
}
