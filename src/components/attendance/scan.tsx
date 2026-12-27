"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Icon } from "@/components/icon";
import { findScan, type Person, type ScanResult } from "@/lib/attendance/view";
import { hourOf } from "@/lib/time";
import { Missing } from "./app";
import { at, Avatar, To, useApp, useSession } from "./context";
import { SessionDetail } from "./session";

/** Empreinte du QR Code, comparée à celles de la liste. */
async function digest(text: string) {
  const b = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

type Reader = (video: HTMLVideoElement) => Promise<string | null>;
type Detector = { detect(v: HTMLVideoElement): Promise<{ rawValue: string }[]> };
type DetectorClass = { new (o: { formats: string[] }): Detector; getSupportedFormats(): Promise<string[]> };

/** Lecteur du téléphone s'il existe (Android), sinon jsQR (iPhone). */
async function makeReader(): Promise<Reader> {
  const Native = (window as unknown as { BarcodeDetector?: DetectorClass }).BarcodeDetector;
  if (Native && (await Native.getSupportedFormats().catch(() => [] as string[])).includes("qr_code")) {
    const d = new Native({ formats: ["qr_code"] });
    return async (v) => (await d.detect(v))[0]?.rawValue ?? null;
  }
  const { default: jsQR } = await import("jsqr");
  const canvas = document.createElement("canvas");
  const size = (canvas.width = canvas.height = 480);
  const g = canvas.getContext("2d", { willReadFrequently: true })!;
  return async (v) => {
    const side = Math.min(v.videoWidth, v.videoHeight);
    if (!side) return null;
    g.drawImage(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, 0, 0, size, size);
    return jsQR(g.getImageData(0, 0, size, size).data, size, size, { inversionAttempts: "dontInvert" })?.data ?? null;
  };
}

function problem(e: unknown) {
  const name = e instanceof Error ? e.name : "";
  if (!window.isSecureContext) return "La caméra marche seulement avec une adresse en https.";
  if (name === "NotAllowedError") return "Autorisez la caméra dans les réglages du navigateur, puis réessayez.";
  if (name === "NotFoundError") return "Aucune caméra sur cet appareil.";
  if (name === "NotReadableError") return "La caméra est utilisée par une autre application.";
  return "La caméra ne démarre pas.";
}

function Camera({ paused, onCode }: { paused: boolean; onCode: (text: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState("");
  const [run, setRun] = useState(0);
  const code = useEffectEvent((t: string) => { if (!paused) onCode(t); });
  const isPaused = useEffectEvent(() => paused);
  useEffect(() => {
    let stream: MediaStream | undefined;
    let stop = false;
    let timer = 0;
    async function start() {
      try {
        if (!navigator.mediaDevices) throw new Error("no camera");
        const [s, read] = await Promise.all([
          navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } } }),
          makeReader(),
        ]);
        stream = s;
        if (stop) return halt();
        const v = video.current!;
        v.srcObject = s;
        await v.play().catch(() => {});
        setError("");
        const tick = async () => {
          if (stop) return;
          if (!isPaused() && v.readyState >= 2) {
            const text = await read(v).catch(() => null);
            if (text && !stop) code(text);
          }
          timer = window.setTimeout(tick, 120);
        };
        void tick();
      } catch (e) {
        if (!stop) setError(problem(e));
      }
    }
    function halt() {
      stop = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    }
    // La caméra s'éteint quand l'application passe en arrière-plan.
    const visible = () => {
      if (document.visibilityState === "visible") setRun((n) => n + 1);
      else halt();
    };
    document.addEventListener("visibilitychange", visible);
    void start();
    return () => {
      document.removeEventListener("visibilitychange", visible);
      halt();
    };
  }, [run]);
  return (
    <>
      <video ref={video} muted playsInline aria-hidden />
      {error ? (
        <div className="scan-error" role="alert"><Icon name="camera" size={28} /><p>{error}</p><button className="btn" onClick={() => setRun((n) => n + 1)}>Réessayer</button></div>
      ) : (
        <div className="frame"><i /><i /><i /><i /><p>Placez le QR Code dans le cadre</p></div>
      )}
    </>
  );
}

type Found = ScanResult | { kind: "foreign" };

export function ScanView({ courseId, day }: { courseId: string; day: string }) {
  const { snap, state, store } = useApp();
  const s = useSession(courseId, day);
  const [found, setFound] = useState<(Found & { at: number }) | null>(null);
  const busy = useRef(false);
  const last = useRef({ text: "", until: 0 });

  const release = () => {
    last.current.until = Date.now() + 2500;
    busy.current = false;
    setFound(null);
  };
  async function onCode(text: string) {
    // Le même QR Code resté devant la caméra n'est pas relu tout de suite ; un autre remplace le message affiché.
    const now = Date.now();
    if (busy.current || !s || (text === last.current.text && now < last.current.until)) return;
    busy.current = true;
    last.current = { text, until: now + 5500 };
    const r: Found = text.startsWith("PRS:") ? findScan(snap, s, await digest(text)) : { kind: "foreign" };
    navigator.vibrate?.(r.kind === "ok" ? 60 : [60, 60, 60]);
    setFound({ ...r, at: now });
    busy.current = r.kind === "ok";
  }
  const releaseLater = useEffectEvent(release);
  const auto = found && found.kind !== "ok";
  useEffect(() => {
    if (!auto) return;
    const t = setTimeout(releaseLater, 3000);
    return () => clearTimeout(t);
  }, [auto, found]);

  if (!s) return <main className="phone"><Missing /></main>;
  if (s.closedAt) return <main className="phone"><SessionDetail courseId={courseId} day={day} /></main>;
  const recent = s.present.reduce<Person | null>((a, p) => (!a || p.mark!.at > a.mark!.at ? p : a), null);
  const confirm = (p: Person) => {
    store.add({ type: "mark", courseId, day, studentId: p.id, present: true, method: "qr" });
    release();
  };
  return (
    <main className="scan">
      <Camera paused={found?.kind === "ok"} onCode={onCode} />
      <header>
        <To href="/" className="round" aria-label="Retour à l’accueil"><Icon name="left" size={22} /></To>
        <div><h1>{s.course.name}</h1><p>{state.status === "offline" ? "Pas d’Internet, tout est gardé" : s.course.promotion}</p></div>
        <p className="pill num" aria-label={`${s.present.length} présents sur ${s.people.length}`}>{s.present.length} / {s.people.length}</p>
      </header>
      {found?.kind === "ok" ? (
        <section className="sheet-up" role="dialog" aria-modal aria-label="Étudiant reconnu">
          <div className="row" style={{ gap: 16 }}>
            <Avatar key={found.person.id} person={found.person} className="face photo" />
            <div className="tight"><h2>{found.person.name}</h2><p className="muted">{found.person.matricule}</p><p className="muted">{s.course.promotion}, {hourOf(found.at)}</p></div>
          </div>
          <p className="note">{found.person.photo ? "Vérifiez que la photo correspond à la personne devant vous." : "Pas de photo : vérifiez le nom avec la personne devant vous."}</p>
          <button className="btn main big" autoFocus onClick={() => confirm(found.person)}><Icon name="check" size={22} />Confirmer la présence</button>
          <button className="btn soft danger" onClick={release}>Ce n’est pas cette personne</button>
        </section>
      ) : (
        <footer>
          {found ? (
            <div role="alert" className={found.kind === "already" ? "said ok" : "said"}>
              <strong>{found.kind === "already" ? `${found.person.name} est déjà enregistré` : found.kind === "other" ? `${found.name} n’est pas dans ${s.course.promotion}` : found.kind === "unknown" ? "QR Code inconnu" : "Ce n’est pas un QR Code étudiant"}</strong>
              <span>{found.kind === "already" ? `Présent depuis ${hourOf(found.person.mark!.at)}` : found.kind === "other" ? `Sa promotion : ${found.promotion}` : found.kind === "unknown" ? "Étudiant d’une autre promotion, ou ancien QR Code. Utilisez « Chercher »." : "Demandez à l’étudiant son QR Code de présence."}</span>
            </div>
          ) : recent && (
            <div className="said ok" role="status"><strong>{recent.name}</strong><span>{recent.matricule}, présent à {hourOf(recent.mark!.at)}</span></div>
          )}
          <div className="row">
            <To className="btn big" href={at("chercher", courseId, day)}><Icon name="search" />Chercher</To>
            <To className="btn main big" href={at("cloture", courseId, day)}>Terminer</To>
          </div>
        </footer>
      )}
    </main>
  );
}
