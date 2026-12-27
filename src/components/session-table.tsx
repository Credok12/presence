import Link from "next/link";
import { takenBy, type SessionRow } from "@/lib/history";
import { hourOf, shortDay } from "@/lib/time";

/** `short` : la promotion passe sous le cours, pour les endroits étroits. */
export function SessionTable({ rows, dates, short }: { rows: SessionRow[]; dates?: boolean; short?: boolean }) {
  return (
    <div className="scroll">
      <table className="table" style={{ minWidth: short ? 560 : 720 }}>
        <thead><tr>{dates && <th scope="col">Date</th>}<th scope="col">Heure</th><th scope="col">Cours</th>{!short && <th scope="col">Promotion</th>}<th scope="col">Prise par</th><th scope="col">Présents</th><th scope="col">État</th></tr></thead>
        <tbody>
          {rows.map((s) => (
            <tr key={s.id}>
              {dates && <td className="num">{shortDay(s.day)}</td>}
              <td className="num muted">{hourOf(s.openedAt)}</td>
              <th scope="row"><span className="tight"><Link href={`/admin/seances/${s.id}`}>{s.course}</Link>{short && <span className="muted small" style={{ fontWeight: 400 }}>{s.promotion}</span>}</span></th>
              {!short && <td className="muted">{s.promotion}</td>}
              <td>{takenBy(s)}</td>
              <td className="num strong" style={{ whiteSpace: "nowrap" }}>{s.present} / {s.total}</td>
              <td><span className={s.closedAt ? "pill" : "pill ok"}>{s.closedAt ? "Clôturée" : "En cours"}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
