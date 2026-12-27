export type Method = "qr" | "manuel" | "correction" | "cloture";

/**
 * Tout ce qui se passe sur le téléphone est noté comme un événement, puis envoyé dès qu'il y a Internet.
 * Une séance est désignée par son cours et son jour : deux téléphones hors ligne parlent donc de la même.
 */
export type Event = {
  id: string;
  type: "open" | "mark" | "close" | "cancel";
  courseId: string;
  day: string;
  at: number;
  studentId?: string;
  present?: boolean;
  method?: "qr" | "manuel" | "correction";
};

export type Student = { id: string; name: string; matricule: string; /** Empreinte du QR Code, jamais le code. */ qr: string; /** Version de la photo, 0 sans photo. */ photo: number };

export type Session = {
  courseId: string;
  day: string;
  openedAt: number;
  openedBy: string;
  closedAt: number | null;
  auto: boolean;
  rows: [studentId: string, present: 0 | 1, at: number, method: Method][];
  /** Étudiants de cette séance qui ne sont plus dans la promotion. */
  others: { id: string; name: string; matricule: string }[];
};

export type Course = { id: string; name: string; promotionId: string; promotion: string };

/** Une séance dans l'historique : tout, sauf les noms des étudiants. */
export type Past = Pick<Session, "courseId" | "day" | "openedAt" | "closedAt" | "auto"> & { by: string; present: number; total: number };
export type Rates = Record<string, [present: number, total: number]>;

export type Snapshot = {
  user: { id: string; name: string; role: "prof" | "cp" };
  courses: Course[];
  /** Étudiants actifs, par promotion. */
  students: Record<string, Student[]>;
  /** Séances des derniers jours, et celles que l'on vient d'ouvrir. */
  sessions: Record<string, Session>;
  /** Toutes les séances de ces cours. */
  history: Past[];
  /** Présences de chaque étudiant dans ces cours. */
  rates: Rates;
};

export type SyncRequest = {
  /** Propriétaire des événements : ils ne partent jamais sous un autre compte. */
  user: string;
  /** Heure du téléphone : si elle est fausse, le serveur corrige. */
  now: number;
  events: Event[];
  /** Empreintes de ce que le téléphone possède déjà, pour ne pas le renvoyer. */
  have: { students: Record<string, string>; sessions: Record<string, string>; history?: string; rates?: string };
  /** Anciennes séances à recevoir en entier. */
  want?: string[];
};

export type Same = { same: true };
export type SyncResponse = {
  now: number;
  user: Snapshot["user"];
  courses: Course[];
  students: Record<string, { v: string; list: Student[] } | Same>;
  sessions: Record<string, { v: string; session: Session } | Same>;
  history: { v: string; list: Past[] } | Same;
  rates: { v: string; map: Rates } | Same;
  refused: { id: string; reason: string }[];
};

export const sessionKey = (courseId: string, day: string) => `${courseId}/${day}`;
