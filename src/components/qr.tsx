import { qrPath } from "@/lib/qr";

export function Qr({ token, label, size }: { token: string; label: string; size?: number }) {
  const { size: n, d } = qrPath(token);
  return <svg viewBox={`0 0 ${n} ${n}`} role="img" aria-label={label} shapeRendering="crispEdges" width={size} height={size}><path d={d} fill="#000" /></svg>;
}
