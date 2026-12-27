import QRCode from "qrcode";
import { QR_PREFIX } from "./crypto";

/** Dessin du QR Code en un seul tracé SVG, net à toutes les tailles. */
export function qrPath(token: string) {
  const { modules } = QRCode.create(QR_PREFIX + token, { errorCorrectionLevel: "M" });
  let d = "";
  for (let y = 0; y < modules.size; y++) {
    for (let x = 0; x < modules.size; x++) {
      if (!modules.get(y, x)) continue;
      let w = 1;
      while (x + w < modules.size && modules.get(y, x + w)) w++;
      d += `M${x} ${y}h${w}v1h-${w}z`;
      x += w;
    }
  }
  return { size: modules.size, d };
}

export function qrPng(token: string) {
  return QRCode.toBuffer(QR_PREFIX + token, { errorCorrectionLevel: "M", width: 900, margin: 4 });
}
