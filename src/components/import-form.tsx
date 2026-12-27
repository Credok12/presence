"use client";

import { useState, useTransition } from "react";
import { previewImport, saveImport, type ImportPreview } from "@/actions/students";
import { plural } from "@/lib/text";
import { Icon } from "./icon";

const SHOWN = 100;

export function ImportForm({ promotions, promotionId }: { promotions: { id: string; name: string }[]; promotionId: string }) {
  const [promo, setPromo] = useState(promotionId);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  function read(nextPromo: string, nextFile: File | null) {
    setPreview(null);
    setError("");
    if (!nextPromo || !nextFile) return;
    if (nextFile.size > 4.5 * 1024 * 1024) return setError("Ce fichier est trop lourd (4,5 Mo au maximum).");
    start(async () => {
      const fd = new FormData();
      fd.set("promotionId", nextPromo);
      fd.set("file", nextFile);
      try {
        setPreview(await previewImport(fd));
      } catch {
        setError("Le fichier n’a pas pu être lu. Vérifiez votre connexion et réessayez.");
      }
    });
  }

  const ok = preview && "rows" in preview ? preview : null;
  const ignored = ok ? ok.rows.length - ok.ready : 0;
  const name = promotions.find((p) => p.id === promo)?.name;
  const message = error || (preview && "error" in preview ? preview.error : "");

  return (
    <>
      <section className="card form">
        <div className="field">
          <label htmlFor="promo">Promotion</label>
          <select id="promo" className="input" style={{ maxWidth: 360 }} value={promo} disabled={pending} onChange={(e) => { setPromo(e.target.value); read(e.target.value, file); }}>
            <option value="" disabled>Choisir</option>
            {promotions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="file">Fichier Excel ou CSV</label>
          <div className="drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f && !pending) { setFile(f); read(promo, f); } }}>
            <span className="tile ok"><Icon name="file" size={24} /></span>
            <span className="tight grow">
              <span className="strong" style={{ overflowWrap: "anywhere" }}>{file ? file.name : "Déposez le fichier ici"}</span>
              <span className="muted small">{pending ? "Lecture en cours…" : ok ? `${plural(ok.rows.length, "ligne")}, pour ${name}` : "Colonnes : Matricule, Nom, Postnom, Prénom"}</span>
            </span>
            <span className="btn soft">{file ? "Changer" : "Choisir un fichier"}</span>
            <input id="file" type="file" accept=".xlsx,.csv" disabled={pending} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) { setFile(f); read(promo, f); } }} />
          </div>
        </div>
        {file && !promo && <p className="alert warn">Choisissez la promotion pour lire le fichier.</p>}
        {message && <p role="alert" className="alert">{message}</p>}
      </section>
      {ok && (
        <>
          <div className="stats" role="status">
            <div className="count ok"><b className="num">{ok.ready}</b>{ok.ready > 1 ? "étudiants prêts" : "étudiant prêt"}</div>
            {ignored > 0 && <div className="count warn"><b className="num">{ignored}</b>{ignored > 1 ? "lignes ignorées" : "ligne ignorée"}</div>}
          </div>
          <section className="card flush">
            <div className="scroll">
              <table className="table" style={{ minWidth: 640 }}>
                <thead><tr><th scope="col">Nom complet</th><th scope="col">Matricule</th><th scope="col">Ligne</th><th scope="col">Vérification</th></tr></thead>
                <tbody>
                  {ok.rows.slice(0, SHOWN).map((r) => (
                    <tr key={r.line}><th scope="row">{r.name || "—"}</th><td className="num">{r.matricule || "—"}</td><td className="num">{r.line}</td><td><span className={r.problem ? "pill warn" : "pill ok"}>{r.problem || "Prêt"}</span></td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            {ok.rows.length > SHOWN && <p className="note" style={{ padding: "12px 20px" }}>Et {plural(ok.rows.length - SHOWN, "autre ligne", "autres lignes")}.</p>}
          </section>
          <div className="card row wrap between" style={{ padding: "14px 14px 14px 20px" }}>
            <p className="muted">Un QR Code sera créé pour chaque étudiant.</p>
            <button
              className="btn main"
              disabled={pending || !ok.ready}
              onClick={() => start(async () => {
                const res = await saveImport(promo, ok.rows.filter((r) => !r.problem).map(({ name, matricule }) => ({ name, matricule })));
                if (res?.error) setError(res.error);
              })}
            >
              {ok.ready ? `Enregistrer ${plural(ok.ready, "étudiant")}` : "Rien à enregistrer"}
            </button>
          </div>
        </>
      )}
    </>
  );
}
