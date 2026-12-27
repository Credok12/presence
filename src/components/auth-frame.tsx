import type { ReactNode } from "react";
import { Icon } from "./icon";

/** Écrans avant l'entrée dans l'application : simple colonne sur téléphone, carte avec image sur PC. */
export function AuthFrame({ children }: { children: ReactNode }) {
  return (
    <div className="auth">
      <div className="auth-card">
        <main className="login">
          <span className="auth-logo pc-only"><Icon name="check" width={2.6} /></span>
          {children}
        </main>
        <div className="auth-art" />
      </div>
    </div>
  );
}
