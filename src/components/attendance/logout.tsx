"use client";

import { useState } from "react";
import { logout } from "@/actions/auth";
import { forgetOffline } from "@/lib/attendance/offline";
import { createStore } from "@/lib/attendance/store";
import { plural } from "@/lib/text";

/** Envoie ce qui attend, puis retire les listes d'étudiants de ce téléphone. */
export function StaffLogout({ userId }: { userId: string }) {
  const [busy, setBusy] = useState(false);
  async function leave() {
    setBusy(true);
    const store = createStore(userId);
    await store.sync();
    const n = store.get().events.length;
    if (n && !window.confirm(`${plural(n, "enregistrement")} pas encore envoyé${n > 1 ? "s" : ""}. ${n > 1 ? "Ils partiront" : "Il partira"} quand vous vous reconnecterez sur ce téléphone. Se déconnecter ?`)) return setBusy(false);
    await store.forget().catch(() => {});
    await forgetOffline();
    await logout();
  }
  return <button type="button" className="btn soft danger" disabled={busy} onClick={leave}>Se déconnecter</button>;
}
