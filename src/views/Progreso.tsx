import { useStore } from '../store';
import { addDays, mondayOf, shortDate, WEEKDAYS_SHORT, weekday } from '../planner/dates';
import { planMinutes, subjectProgress } from '../planner/planner';
import { Card, H2, hm } from '../ui';

const PLANNED = '#cbd5e1'; // gris de contexto: lo previsto
const REAL = '#257de0'; // lo estudiado

/** Racha: días seguidos (hasta hoy o ayer) con estudio. Los días libres no la rompen. */
export function streak(logs: Record<string, { closed: boolean; studiedMinutes: number }>, today: string, isFree: (d: string) => boolean): number {
  let d = logs[today]?.closed ? today : addDays(today, -1);
  let n = 0;
  for (let guard = 0; guard < 400; guard++, d = addDays(d, -1)) {
    const l = logs[d];
    if (l?.closed && l.studiedMinutes > 0) { n++; continue; }
    if (isFree(d)) continue;
    break;
  }
  return n;
}

function PairBar({ planned, real, max }: { planned: number; real: number | null; max: number }) {
  const w = (v: number) => `${max ? Math.min(100, (v / max) * 100) : 0}%`;
  return (
    <div className="space-y-[2px]">
      <div className="h-2.5 rounded-r" style={{ width: w(planned), background: PLANNED }} />
      {real !== null && <div className="h-2.5 rounded-r" style={{ width: w(real), background: REAL }} />}
    </div>
  );
}

export default function Progreso() {
  const { state, plan, today } = useStore();
  const isFree = (d: string) => state.exceptions.some((e) => e.date === d && e.type === 'libre');
  const plannedFor = (d: string) => state.logs[d]?.closed ? state.logs[d].plannedMinutes : (plan.days.find((x) => x.date === d) ? planMinutes(plan.days.find((x) => x.date === d)!) : 0);
  const realFor = (d: string) => (state.logs[d]?.closed ? state.logs[d].studiedMinutes : null);

  // Días: desde el primer Balance (como mucho dos semanas atrás) o hoy, hasta dentro de 6 días
  const logged = Object.keys(state.logs).filter((d) => state.logs[d].closed).sort();
  const first = logged[0] ? (logged[0] < addDays(today, -13) ? addDays(today, -13) : logged[0]) : today;
  const days: string[] = [];
  for (let d = first; d <= addDays(today, 6); d = addDays(d, 1)) days.push(d);
  const maxDay = Math.max(60, ...days.map((d) => Math.max(plannedFor(d), realFor(d) ?? 0)));

  const weeks: string[] = [];
  const lastWeek = mondayOf(plan.to > today ? plan.to : today);
  for (let m = mondayOf(first); m <= lastWeek; m = addDays(m, 7)) weeks.push(m);
  const weekSum = (m: string, f: (d: string) => number | null) => {
    let t = 0; let any = false;
    for (let i = 0; i < 7; i++) { const v = f(addDays(m, i)); if (v !== null) { t += v; any = true; } }
    return any ? t : null;
  };
  const minWeek = state.settings.weeklyMinHours * 60;
  const maxWeek = Math.max(minWeek, ...weeks.map((m) => Math.max(weekSum(m, plannedFor) ?? 0, weekSum(m, realFor) ?? 0)));
  const s = streak(state.logs, today, isFree);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Card><div className="text-sm text-slate-500">Racha de días con estudio</div><div className="text-4xl font-semibold">{s}</div></Card>
        <Card><div className="text-sm text-slate-500">Esta semana</div><div className="text-4xl font-semibold">{hm(weekSum(mondayOf(today), realFor) ?? 0)}</div>
          <div className="text-sm text-slate-500">mínimo {state.settings.weeklyMinHours} h</div></Card>
      </div>

      <div className="flex gap-4 text-sm text-slate-600">
        <span className="flex items-center gap-1"><span className="inline-block h-3 w-5 rounded" style={{ background: PLANNED }} /> Previsto</span>
        <span className="flex items-center gap-1"><span className="inline-block h-3 w-5 rounded" style={{ background: REAL }} /> Estudiado (Balance)</span>
      </div>

      <Card>
        <H2>Por día</H2>
        <ul className="space-y-2">
          {days.map((d) => {
            const p = plannedFor(d); const r = realFor(d);
            return (
              <li key={d} className="grid grid-cols-[4.5rem_1fr_7.5rem] items-center gap-2">
                <span className={`tabular-nums ${d === today ? 'font-bold' : ''}`}>{WEEKDAYS_SHORT[weekday(d)]} {shortDate(d)}</span>
                <PairBar planned={p} real={r} max={maxDay} />
                <span className="text-right text-sm tabular-nums">{r === null ? '—' : hm(r)} / {hm(p)}</span>
              </li>
            );
          })}
        </ul>
      </Card>

      <Card>
        <H2>Por semana</H2>
        <ul className="space-y-3">
          {weeks.map((m) => {
            const p = weekSum(m, plannedFor) ?? 0; const r = weekSum(m, realFor);
            const below = r !== null && m < mondayOf(today) && r < minWeek;
            return (
              <li key={m}>
                <div className="flex justify-between text-sm"><span>Semana del {shortDate(m)}</span>
                  <span className="tabular-nums">{r === null ? '—' : hm(r)} / {hm(p)} {below && <b className="text-red-700">⚠ bajo el mínimo</b>}</span></div>
                <div className="relative">
                  <PairBar planned={p} real={r} max={maxWeek} />
                  <div className="absolute -top-1 -bottom-1 w-0.5 bg-slate-800" style={{ left: `${(minWeek / maxWeek) * 100}%` }} title={`Mínimo ${state.settings.weeklyMinHours} h`} />
                </div>
              </li>
            );
          })}
        </ul>
        <p className="mt-2 text-sm text-slate-500">La raya negra marca el mínimo semanal de {state.settings.weeklyMinHours} h.</p>
      </Card>

      <Card>
        <H2>Hecho por asignatura</H2>
        <ul className="space-y-3">
          {state.subjects.map((sub) => {
            const pr = subjectProgress(state, sub.id);
            return (
              <li key={sub.id}>
                <div className="flex justify-between"><span>{sub.short}</span><span className="tabular-nums">{pr.pct} % · {hm(pr.done)} de {hm(pr.total)}</span></div>
                <div className="h-3 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full" style={{ width: `${pr.pct}%`, background: sub.color }} /></div>
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}
