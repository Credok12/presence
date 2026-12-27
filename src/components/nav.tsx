"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./icon";
import { useCentered } from "./use-centered";

const ADMIN: [string, string, IconName][] = [
  ["/admin", "Tableau de bord", "grid"],
  ["/admin/etudiants", "Étudiants", "users"],
  ["/admin/comptes", "Profs et CP", "id"],
  ["/admin/promotions", "Promotions et cours", "book"],
  ["/admin/seances", "Séances", "clock"],
  ["/admin/rapports", "Rapports", "chart"],
  ["/admin/profil", "Mon compte", "user"],
];
const STAFF: [string, string, IconName][] = [
  ["/", "Accueil", "home"],
  ["/?v=seances", "Séances", "clock"],
  ["/?v=etudiants", "Étudiants", "users"],
];

function Items({ items, root }: { items: typeof ADMIN; root: string }) {
  const path = usePathname();
  return items.map(([href, label, icon]) => {
    const on = href === root ? path === root : path.startsWith(href);
    return (
      <Link key={href} href={href} aria-current={on ? "page" : undefined}>
        <Icon name={icon} />
        <span>{label}</span>
      </Link>
    );
  });
}
export function AdminMenu() {
  const ref = useCentered(usePathname());
  return <nav ref={ref} aria-label="Menu" className="menu"><Items items={ADMIN} root="/admin" /></nav>;
}

/** Sur la page d'accueil, `go` change d'écran sans demander la page au serveur : ça marche donc hors ligne. */
export function StaffTabs({ current, go }: { current: string; go?: (href: string) => void }) {
  return (
    <nav aria-label="Menu" className="tabs">
      {STAFF.map(([href, label, icon]) => (
        <Link key={href} href={href} prefetch={false} aria-current={href === current ? "page" : undefined} onClick={go ? (e) => { e.preventDefault(); go(href); } : undefined}>
          <Icon name={icon} />
          <span>{label}</span>
        </Link>
      ))}
    </nav>
  );
}
