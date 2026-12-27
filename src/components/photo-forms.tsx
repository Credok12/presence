"use client";

import Link from "next/link";
import { useState } from "react";
import { removePhoto, savePhoto, savePhotoByMatricule } from "@/actions/photos";
import { shrinkPhoto } from "@/lib/photo";
import { plural } from "@/lib/text";
import { Icon } from "./icon";

async function pack(file: File) {
  const fd = new FormData();
  fd.set("photo", await shrinkPhoto(file), "photo.jpg");
  return fd;
}
const UNREADABLE = "Cette photo ne peut pas être lue. Essayez en JPG ou PNG.";

/** Photo d'un étudiant, montrée au prof au moment du scan. */
export function PhotoForm({ student, version }: { student: { id: string; name: string }; version: number | null }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(work: () => Promise<{ error?: string } | null>) {
    setBusy(true);
    setError("");
    try {
      setError((await work())?.error ?? "");
    } catch {
      setError(UNREADABLE);
    }
    setBusy(false);
  }
  return (
    <section className="card stack">
      <h2>Photo</h2>
      <div className="row" style={{ gap: 16 }}>
        {version ? (
          // eslint-disable-next-line @next/next/no-img-element -- photo privée, déjà petite
          <img className="face photo" src={`/photo/${student.id}?v=${version}`} alt={`Photo de ${student.name}`} />
        ) : <span className="face photo" aria-hidden><Icon name="camera" size={30} /></span>}
        <div className="stack" style={{ gap: 8, alignItems: "flex-start" }}>
          <label className="btn go file" aria-busy={busy}>
            {busy ? "Envoi…" : version ? "Changer la photo" : "Ajouter une photo"}
            <input type="file" accept="image/*" disabled={busy} onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void run(async () => savePhoto(student.id, await pack(f)));
            }} />
          </label>
          {version && <button className="btn soft danger" disabled={busy} onClick={() => window.confirm("Retirer cette photo ?") && run(() => removePhoto(student.id))}>Retirer</button>}
        </div>
      </div>
      {error && <p role="alert" className="alert">{error}</p>}
      <p className="note">Elle s’affiche au moment du scan, pour vérifier la personne.</p>
    </section>
  );
}

/** Plusieurs photos d'un coup : INF001.jpg va à l'étudiant INF001. */
export function PhotoImport() {
  const [state, setState] = useState<{ done: number; total: number; saved: number; problems: { file: string; why: string }[] } | null>(null);
  const busy = !!state && state.done < state.total;
  async function send(files: File[]) {
    const s = { done: 0, total: files.length, saved: 0, problems: [] as { file: string; why: string }[] };
    setState({ ...s });
    for (const f of files) {
      let why = "";
      try {
        why = (await savePhotoByMatricule(f.name.replace(/\.[^.]+$/, ""), await pack(f)))?.error ?? "";
      } catch {
        why = UNREADABLE;
      }
      s.done++;
      if (why) s.problems = [...s.problems, { file: f.name, why }];
      else s.saved++;
      setState({ ...s });
    }
  }
  return (
    <section className="card stack">
      <div className="drop">
        <span className="tile ok"><Icon name="camera" /></span>
        <span className="tight grow"><span className="strong">{busy ? `Envoi de ${state.done} sur ${state.total}…` : "Déposez les photos ici"}</span><span className="muted small">Le nom du fichier est le matricule, par exemple INF001.jpg</span></span>
        <span className="btn soft">Choisir les photos</span>
        <input type="file" accept="image/*" multiple disabled={busy} aria-label="Photos des étudiants" onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          if (files.length) void send(files);
        }} />
      </div>
      {state && !busy && state.saved > 0 && <p role="status" className="alert ok">{plural(state.saved, "photo enregistrée", "photos enregistrées")}. <Link href="/admin/etudiants"><u>Voir les étudiants</u></Link></p>}
      {state && state.problems.length > 0 && (
        <div role="alert" className="alert warn stack" style={{ gap: 6 }}>
          <p className="strong">{plural(state.problems.length, "photo ignorée", "photos ignorées")}</p>
          <ul className="tight">{state.problems.map((p, i) => <li key={i}>{p.file} : {p.why}</li>)}</ul>
        </div>
      )}
    </section>
  );
}
