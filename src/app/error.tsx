"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="login">
      <div className="tight" style={{ gap: 8 }}><h1>Un problème est survenu</h1><p className="muted">Rien n’a été perdu. Vérifiez votre connexion et réessayez.</p></div>
      <button className="btn main big" onClick={reset}>Réessayer</button>
    </main>
  );
}
