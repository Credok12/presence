import Form from "next/form";
import Link from "next/link";
import type { ReactNode } from "react";
import { initials, LOW, percent, rate } from "@/lib/text";
import { Icon } from "./icon";
import { PasswordInput } from "./password-input";

export function Face({ name, large }: { name: string; large?: boolean }) {
  return <span aria-hidden className={large ? "face large" : "face"}>{initials(name)}</span>;
}

export function Head({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <header className="head">
      <div className="tight">
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {children && <div className="row wrap" style={{ gap: 10 }}>{children}</div>}
    </header>
  );
}

export function Field({ label, name, hint, ...input }: { label: string; name: string; hint?: string } & React.ComponentProps<"input">) {
  const id = `f-${name}`;
  const Input = input.type === "password" ? PasswordInput : "input";
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <Input id={id} name={name} className="input" aria-describedby={hint ? `${id}-h` : undefined} {...input} />
      {hint && <p id={`${id}-h`} className="note">{hint}</p>}
    </div>
  );
}

export function Select({ label, name, children, ...select }: { label: string; name: string } & React.ComponentProps<"select">) {
  const id = `f-${name}`;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} name={name} className="input" {...select}>{children}</select>
    </div>
  );
}

/** Recherche : garde les autres filtres de l'adresse. */
export function Search({ action, q, label, keep = {} }: { action: string; q?: string; label: string; keep?: Record<string, string | undefined> }) {
  return (
    <Form action={action} className="search" role="search">
      <Icon name="search" size={19} />
      {Object.entries(keep).map(([k, v]) => v && <input key={k} type="hidden" name={k} value={v} />)}
      <input type="search" name="q" defaultValue={q} key={q} aria-label={label} placeholder={label} />
    </Form>
  );
}

export function Pager({ page, size, total, href }: { page: number; size: number; total: number; href: (page: string) => string }) {
  if (total <= size) return null;
  return (
    <nav aria-label="Pages" className="row between muted" style={{ fontSize: 15 }}>
      <span className="num">{(page - 1) * size + 1} à {Math.min(total, page * size)} sur {total.toLocaleString("fr-FR")}</span>
      <span className="row" style={{ gap: 8 }}>
        {page > 1 && <Link className="btn" href={href(String(page - 1))}>Précédent</Link>}
        {page * size < total && <Link className="btn" href={href(String(page + 1))}>Suivant</Link>}
      </span>
    </nav>
  );
}
/** Numéro de page demandé, ramené dans les limites. */
export const pageOf = (raw: string | undefined, total: number, size: number) => Math.min(Math.max(1, Math.ceil(total / size)), Math.max(1, Math.trunc(Number(raw)) || 1));

/** Barre de taux, avec le nombre écrit à côté. */
export function Meter({ present, total }: { present: number; total: number }) {
  const r = rate(present, total);
  return (
    <span className="meter" title={`${present.toLocaleString("fr-FR")} présences sur ${total.toLocaleString("fr-FR")}`}>
      <span aria-hidden><i className={r < LOW ? "low" : undefined} style={{ width: `${r}%` }} /></span>
      <b className="num">{percent(present, total)}</b>
    </span>
  );
}

export function Mark({ present }: { present: boolean | null }) {
  return <td className={present === null ? "mark" : present ? "mark p" : "mark a"}>{present === null ? "" : present ? "P" : "A"}</td>;
}
