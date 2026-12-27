import { LOW, percent, plural, rate } from "@/lib/text";
import type { Rate } from "@/lib/history";
import { longDay, shortWeekday } from "@/lib/time";
import { Gauge } from "./gauge";

export function RateGauge({ present, total }: Rate) {
  const r = rate(present, total);
  return (
    <>
      <div className="gauge">
        <Gauge total={50} on={r / 2} label={`Présents ${r} %, absents ${100 - r} %`} />
        <p aria-hidden><b>{percent(present, total)}</b><span className="muted small">7 derniers jours</span></p>
      </div>
      <p className="legend"><span><i className="dot" />Présents {r}&nbsp;%</span><span><i className="dot off" />Absents {100 - r}&nbsp;%</span></p>
    </>
  );
}

/** Une barre par jour, de 0 à 100 %. Le meilleur jour est plus foncé. */
export function DayBars({ days, rates }: { days: string[]; rates: Map<string, Rate> }) {
  const best = Math.max(...days.map((d) => { const x = rates.get(d); return x ? rate(x.present, x.total) : 0; }));
  return (
    <ul className="bars">
      {days.map((d) => {
        const x = rates.get(d);
        const r = x ? rate(x.present, x.total) : 0;
        return (
          <li key={d} className={!x ? "none" : r === best ? "top" : undefined} title={x ? `${longDay(d)} : ${x.present} présences sur ${x.total}` : `${longDay(d)} : aucune séance`}>
            <div>{x && <b>{r}</b>}<i style={x ? { height: `${r * 0.82}%` } : undefined} /></div>
            <span>{shortWeekday(d).replace(".", "")}</span>
            {!x && <span className="sr">aucune séance</span>}
          </li>
        );
      })}
    </ul>
  );
}

const TICKS = 40;
export function PromotionTicks({ name, present, total }: { name: string } & Rate) {
  const r = rate(present, total);
  const lit = Math.round((r / 100) * TICKS);
  const path = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => `M${2 + (from + i) * 7} 2V14`).join("");
  return (
    <div className="tight" style={{ gap: 7 }} title={`${plural(present, "présence")} sur ${total.toLocaleString("fr-FR")}`}>
      <p className="row between small"><span style={{ fontWeight: 500 }}>{name}</span><b className="num">{percent(present, total)}</b></p>
      <svg className="ticks" viewBox={`0 0 ${TICKS * 7 - 3} 16`} preserveAspectRatio="none" aria-hidden strokeWidth="3.6" strokeLinecap="round" fill="none">
        <path d={path(lit, TICKS)} stroke="#dde1df" />
        <path d={path(0, lit)} stroke={r < LOW ? "#f59e0b" : "var(--green)"} />
      </svg>
    </div>
  );
}
