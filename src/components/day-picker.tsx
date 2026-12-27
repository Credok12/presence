"use client";

import { useRouter } from "next/navigation";

export function DayPicker({ day, max }: { day: string; max: string }) {
  const router = useRouter();
  return <input key={day} type="date" className="input" aria-label="Choisir un jour" defaultValue={day} max={max} onChange={(e) => e.target.value && router.push(`/admin/seances?d=${e.target.value}`)} />;
}
