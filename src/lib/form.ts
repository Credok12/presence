export type FormState = {
  error?: string;
  ok?: string;
  /** Mot de passe provisoire, affiché une seule fois. */
  secret?: { name: string; login: string; password: string };
} | null;

export const isUniqueError = (e: unknown) => {
  const err = e as { code?: string; cause?: { code?: string } };
  return [err?.code, err?.cause?.code].includes("SQLITE_CONSTRAINT_UNIQUE");
};
export const isForeignKeyError = (e: unknown) => {
  const err = e as { code?: string; cause?: { code?: string } };
  return [err?.code, err?.cause?.code].some((c) => c?.startsWith("SQLITE_CONSTRAINT_FOREIGNKEY") || c === "SQLITE_CONSTRAINT_TRIGGER");
};
