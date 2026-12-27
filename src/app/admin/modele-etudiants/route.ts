import { templateXlsx } from "@/lib/import";
import { requireAdmin } from "@/lib/session";

export async function GET() {
  await requireAdmin();
  return new Response(new Uint8Array(await templateXlsx()), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="modele-etudiants.xlsx"',
      "Cache-Control": "private, no-store",
    },
  });
}
