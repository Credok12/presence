"use client";

import { useState } from "react";
import { Icon } from "./icon";

export function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState<boolean | null>(null);
  return (
    <button
      type="button"
      className="btn"
      onClick={() => navigator.clipboard.writeText(text).then(() => setDone(true), () => setDone(false))}
    >
      {done ? "Copié" : done === false ? "Copie impossible, notez-le" : "Copier"}
    </button>
  );
}

export function PrintButton() {
  return (
    <button type="button" className="btn main" onClick={() => window.print()}>
      <Icon name="print" />
      Imprimer
    </button>
  );
}
