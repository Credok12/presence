import type { Metadata } from "next";
import { StaffLogout } from "@/components/attendance/logout";
import { StaffTabs } from "@/components/nav";
import { Profile } from "@/components/profile";
import { requireStaff } from "@/lib/session";

export const metadata: Metadata = { title: "Mon compte" };
export default async function StaffProfilePage() {
  const user = await requireStaff();
  return (
    <>
      <main className="phone"><h1>Mon compte</h1><Profile user={user} logoutButton={<StaffLogout userId={user.id} />} /></main>
      <StaffTabs current="/profil" />
    </>
  );
}
