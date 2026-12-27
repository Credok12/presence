"use client";

import { startTransition, useActionState, useEffect, useRef, type ReactNode } from "react";
import type { FormState } from "@/lib/form";
import { CopyButton } from "./buttons";

type Props = {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  submit: ReactNode;
  children?: ReactNode;
  className?: string;
  button?: string;
  /** Question posée avant d'envoyer. */
  confirm?: string;
  /** Vide le formulaire après un succès. */
  reset?: boolean;
  extra?: ReactNode;
};

/** Formulaire qui garde la saisie en cas d'erreur et affiche la réponse du serveur. */
export function ActionForm({ action, submit, children, className = "form", button = "btn main", confirm, reset, extra }: Props) {
  const [state, run, pending] = useActionState(action, null);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (reset && state?.ok) form.current?.reset();
  }, [state, reset]);
  return (
    <form
      ref={form}
      action={run}
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        if (pending || (confirm && !window.confirm(confirm))) return;
        const fd = new FormData(e.currentTarget);
        startTransition(() => run(fd));
      }}
    >
      {children}
      {state?.error && <p role="alert" className="alert">{state.error}</p>}
      {state?.ok && !state.secret && <p role="status" className="alert ok">{state.ok}</p>}
      {state?.secret && (
        <div role="status" className="secret">
          <p className="strong">Mot de passe provisoire de {state.secret.name}</p>
          <code>{state.secret.password}</code>
          <p className="small">Identifiant : {state.secret.login}. Notez ce mot de passe maintenant, il ne sera plus affiché.</p>
          <CopyButton text={`Présence\nIdentifiant : ${state.secret.login}\nMot de passe provisoire : ${state.secret.password}`} />
        </div>
      )}
      <button className={button} disabled={pending} aria-busy={pending}>{submit}</button>
      {extra}
    </form>
  );
}

/** Bouton seul, pour une action sans champ. */
export function ActionButton({ action, ...props }: Omit<Props, "action"> & { action: () => Promise<FormState> }) {
  return <ActionForm {...props} className={props.className ?? "form"} button={props.button ?? "btn soft"} action={() => action()} />;
}
