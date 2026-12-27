import Link from "next/link";
import { Icon } from "@/components/icon";
import { AdminMenu } from "@/components/nav";
import { requireAdmin } from "@/lib/session";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return (
    <div className="admin">
      <aside className="side">
        <div className="side-in">
          <Link href="/admin" className="brand"><span><Icon name="check" width={2.6} /></span><span>Présence</span></Link>
          <AdminMenu />
        </div>
      </aside>
      <main className="content"><div className="stack">{children}</div></main>
    </div>
  );
}
