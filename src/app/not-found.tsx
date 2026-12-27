import Link from "next/link";

export default function NotFound() {
  return (
    <main className="login">
      <div className="tight" style={{ gap: 8 }}><h1>Page introuvable</h1><p className="muted">Ce que vous cherchez n’existe pas ou a été supprimé.</p></div>
      <Link className="btn main big" href="/">Revenir à l’accueil</Link>
    </main>
  );
}
