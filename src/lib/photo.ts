/** Réduit et recadre une photo dans le navigateur : environ 15 Ko au lieu de plusieurs Mo. */
export const PHOTO_SIZE = 320;
export const PHOTO_MAX_BYTES = 120_000;

export async function shrinkPhoto(file: File): Promise<Blob> {
  const img = await createImageBitmap(file);
  const side = Math.min(img.width, img.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = PHOTO_SIZE;
  const g = canvas.getContext("2d")!;
  g.imageSmoothingQuality = "high";
  // Sur un portrait, le visage est plutôt en haut.
  g.drawImage(img, (img.width - side) / 2, (img.height - side) * 0.25, side, side, 0, 0, PHOTO_SIZE, PHOTO_SIZE);
  img.close();
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.78));
  if (!blob) throw new Error("photo");
  return blob;
}
