import { useState } from 'react';
import { useStore } from '../store';
import { addDays, longDate, mondayOf, parseDate, WEEKDAYS_SHORT, type ISODate } from '../planner/dates';
import type { PlanDay } from '../planner/types';
import { Card, hm, MODE_LABEL, placeText, range, subjectColor, subjectShort } from '../ui';

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** Minutos de estudio por asignatura en un día (sin bloques fijos). */
function bySubject(day: PlanDay): { sid: string; min: number }[] {
  const m = new Map<string, number>();
  for (const i of day.items) {
    if (i.kind === 'fijo' || i.kind === 'examen') continue;
    const sid = i.kind === 'recurrente' ? '__anki' : i.subjectId ?? '__otros';
    m.set(sid, (m.get(sid) ?? 0) + (i.end - i.start));
  }
  return [...m].map(([sid, min]) => ({ sid, min })).sort((a, b) => b.min - a.min);
}

export default function Calendario() {
  const { state, plan, today } = useStore();
  const last = state.subjects.map((s) => s.examDate).filter(Boolean).sort().at(-1) ?? plan.to;
  const end = last > plan.to ? last : plan.to;
  const [sel, setSel] = useState<ISODate>(today);

  const first = mondayOf(today);
  const weeks: ISODate[][] = [];
  for (let m = first; m <= end; m = addDays(m, 7)) weeks.push(Array.from({ length: 7 }, (_, i) => addDays(m, i)));

  const dayOf = (d: ISODate) => plan.days.find((x) => x.date === d);
  const examsOn = (d: ISODate) => state.subjects.filter((s) => s.examDate === d);
  const color = (sid: string) => (sid === '__anki' ? '#0f766e' : subjectColor(state, sid === '__otros' ? undefined : sid));
  const short = (sid: string) => (sid === '__anki' ? 'Anki' : sid === '__otros' ? 'Tarea' : subjectShort(state, sid));

  // Totales que quedan, por asignatura
  const totals = new Map<string, number>();
  for (const d of plan.days) if (d.date >= today) for (const x of bySubject(d)) totals.set(x.sid, (totals.get(x.sid) ?? 0) + x.min);
  const totalAll = [...totals.values()].reduce((a, b) => a + b, 0);

  const selDay = dayOf(sel);
  const selExams = examsOn(sel);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-2xl font-semibold text-slate-800">Calendario de estudio</h2>
        <p className="text-slate-600">Las casillas rojas con 📝 son días de examen. Desde hoy hasta el {longDate(end)}. Toca un día para ver qué toca.</p>
      </div>

      <Card>
        <div className="mb-2 text-sm text-slate-500">Te quedan <b className="text-slate-800">{hm(totalAll)}</b> de estudio planificadas</div>
        <div className="flex flex-wrap gap-2">
          {[...totals].sort((a, b) => b[1] - a[1]).map(([sid, min]) => (
            <span key={sid} className="flex items-center gap-1 rounded-full bg-slate-100 px-2 py-1 text-sm">
              <span className="h-3 w-3 rounded-full" style={{ background: color(sid) }} />{short(sid)} · {hm(min)}
            </span>
          ))}
        </div>
      </Card>

      <div className="rounded-2xl border border-slate-200 bg-white p-2">
        <div className="grid grid-cols-7 gap-1 pb-1 text-center text-xs font-semibold text-slate-500">
          {WEEKDAYS_SHORT.map((w) => <div key={w}>{w}</div>)}
        </div>
        {weeks.map((wk) => {
          const monthStart = wk.find((d) => parseDate(d).getUTCDate() === 1);
          return (
            <div key={wk[0]}>
              {(monthStart || wk === weeks[0]) && (
                <div className="px-1 pb-1 pt-2 text-sm font-semibold capitalize text-slate-700">
                  {MONTHS[parseDate(monthStart ?? wk[0]).getUTCMonth()]} {parseDate(monthStart ?? wk[0]).getUTCFullYear()}
                </div>
              )}
              <div className="grid grid-cols-7 gap-1 pb-1">
                {wk.map((d) => {
                  const pd = dayOf(d);
                  const ex = examsOn(d);
                  const past = d < today;
                  const out = d > end;
                  const subs = pd ? bySubject(pd) : [];
                  const tot = subs.reduce((a, b) => a + b.min, 0);
                  const log = state.logs[d];
                  return (
                    <button key={d} onClick={() => setSel(d)} disabled={out}
                      className={`flex min-h-[78px] min-w-0 flex-col items-stretch gap-[2px] rounded-lg border p-1 text-left ${sel === d ? 'border-slate-800 ring-2 ring-slate-800' : d === today ? 'border-slate-800' : 'border-slate-200'} ${ex.length ? 'bg-red-50' : past || out ? 'bg-slate-50 opacity-60' : 'bg-white'}`}>
                      <span className={`text-xs font-semibold ${d === today ? 'text-slate-900' : 'text-slate-600'}`}>{parseDate(d).getUTCDate()}</span>
                      {ex.map((s) => <span key={s.id} className="truncate rounded bg-red-600 px-[2px] text-[9px] font-bold leading-tight text-white" title={`Examen de ${s.name}`}><span className="sm:hidden">📝</span><span className="hidden sm:inline">{s.short}</span></span>)}
                      {pd?.mode === 'libre' && <span className="text-[10px] text-amber-700">Libre</span>}
                      {subs.slice(0, 3).map((x) => (
                        <span key={x.sid} className="h-1.5 rounded-full" style={{ background: color(x.sid), width: `${Math.max(15, Math.min(100, (x.min / 300) * 100))}%` }} title={`${short(x.sid)} ${hm(x.min)}`} />
                      ))}
                      {tot > 0 && <span className="mt-auto text-[10px] text-slate-500">{Math.round(tot / 6) / 10} h</span>}
                      {!pd && past && log?.closed && <span className="mt-auto text-[10px] text-slate-500">{Math.round(log.studiedMinutes / 6) / 10} h</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      <Card>
        <div className="mb-2 text-lg font-semibold">{longDate(sel).replace(/^./, (c) => c.toUpperCase())}</div>
        {selExams.map((s) => (
          <div key={s.id} className="mb-2 rounded-lg bg-red-600 px-3 py-2 font-semibold text-white">📝 Examen de {s.name}{s.examTime ? ` · ${s.examTime}` : ''}</div>
        ))}
        {selDay && MODE_LABEL[selDay.mode] && <div className="mb-2 rounded-lg bg-amber-100 px-2 py-1 text-sm text-amber-900">{MODE_LABEL[selDay.mode]}</div>}
        {!selDay && <div className="text-slate-500">{sel < today ? (state.logs[sel]?.closed ? `Estudiaste ${hm(state.logs[sel].studiedMinutes)}.` : 'Día pasado.') : 'Fuera del plan.'}</div>}
        {selDay && (
          <ul className="space-y-1">
            {selDay.items.filter((i) => i.kind !== 'fijo').map((i) => (
              <li key={i.key} className="rounded-lg border-l-[6px] bg-slate-50 px-2 py-1" style={{ borderLeftColor: i.kind === 'recurrente' ? '#0f766e' : subjectColor(state, i.subjectId) }}>
                <div className="text-xs text-slate-500">{range(i)}{i.subjectId ? ` · ${subjectShort(state, i.subjectId)}` : ''}{placeText(i) ? ` · ${placeText(i)}` : ''}</div>
                <div>{i.title}</div>
              </li>
            ))}
            {selDay.items.filter((i) => i.kind !== 'fijo').length === 0 && <li className="text-slate-500">Sin estudio este día.</li>}
          </ul>
        )}
      </Card>
    </div>
  );
}
