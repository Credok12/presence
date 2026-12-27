/** Le compteur en petits traits : un trait par étudiant. */
export function Gauge({ total, on, label, width = 280 }: { total: number; on: number; label: string; width?: number }) {
  const ticks = Math.max(2, Math.min(total, 60));
  const lit = total ? Math.round((on / total) * ticks) : 0;
  const line = (i: number) => {
    const a = Math.PI - (Math.PI * i) / (ticks - 1);
    const p = (r: number) => `${(140 + r * Math.cos(a)).toFixed(1)} ${(136 - r * Math.sin(a)).toFixed(1)}`;
    return `M${p(104)}L${p(130)}`;
  };
  const path = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => line(from + i)).join("");
  return (
    <svg viewBox="0 0 280 142" role="img" aria-label={label} style={{ width, maxWidth: "100%", height: "auto" }} fill="none" strokeWidth="3.6" strokeLinecap="round">
      <path d={path(lit, ticks)} stroke="#dde1df" />
      <path d={path(0, lit)} stroke="var(--green)" />
    </svg>
  );
}
