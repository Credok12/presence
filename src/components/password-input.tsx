"use client";

import { useState, type ComponentProps } from "react";
import { Icon } from "./icon";

/** Champ mot de passe avec un œil pour afficher ou masquer la saisie. */
export function PasswordInput(props: ComponentProps<"input">) {
  const [shown, setShown] = useState(false);
  const label = shown ? "Masquer le mot de passe" : "Afficher le mot de passe";
  return (
    <div className="pass">
      <input {...props} type={shown ? "text" : "password"} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
      {/* onMouseDown : le champ garde le curseur, et le clavier du téléphone reste ouvert. */}
      <button type="button" className="eye" aria-label={label} title={label} aria-controls={props.id} onMouseDown={(e) => e.preventDefault()} onClick={() => setShown(!shown)}>
        <Icon name={shown ? "eyeOff" : "eye"} />
      </button>
    </div>
  );
}
