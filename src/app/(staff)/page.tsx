import { Suspense } from "react";
import { StaffApp } from "@/components/attendance/app";
import { requireStaff } from "@/lib/session";

/** Une seule page pour tout l'espace prof et CP : c'est elle qui s'ouvre sans Internet. */
export default async function StaffHomePage() {
  const { id, name } = await requireStaff();
  return (
    <Suspense>
      <StaffApp userId={id} userName={name} />
    </Suspense>
  );
}
