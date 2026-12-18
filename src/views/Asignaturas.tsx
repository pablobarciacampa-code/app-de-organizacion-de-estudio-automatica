import { useStore } from '../store';
import { longDate, shortDate } from '../planner/dates';
import { subjectProgress, unitFinishDates, unitRemaining } from '../planner/planner';
import { PHASE_LABEL, PLACE_LABEL, type Unit } from '../planner/types';
import { Bar, Btn, Card, H2, hm, subjectShort } from '../ui';

export default function Asignaturas() {
  const { state, plan, update, toast } = useStore();
  const finish = unitFinishDates(plan);
  const start = new Map<string, string>();
  for (const d of plan.days) for (const i of d.items) if (i.unitId && !start.has(i.unitId)) start.set(i.unitId, d.date);

  const toggleDone = (u: Unit) => update((s) => ({
    ...s, units: s.units.map((x) => (x.id === u.id ? { ...x, doneMinutes: x.doneMinutes >= x.minutes ? 0 : x.minutes } : x)),
  }));
  const cut = (id: string, value: boolean) => update((s) => ({ ...s, units: s.units.map((x) => (x.id === id ? { ...x, cut: value } : x)) }));

  const loose = state.units.filter((u) => !u.subjectId);

  return (
    <div className="space-y-4">
      {plan.cutSuggestions.length > 0 && (
        <Card className="border-red-300 bg-red-50">
          <div className="text-lg font-semibold text-red-800">No cabe todo: propuesta de recorte</div>
          <p className="text-red-800">
            Faltan {plan.stats.filter((s) => s.missingMinutes > 0).map((s) => `${hm(s.missingMinutes)} de ${subjectShort(state, s.subjectId)}`).join(', ')}.
            Primero lo opcional y después la 2.ª pasada de los tipos menos importantes:
          </p>
          <ul className="mt-2 space-y-2">
            {plan.cutSuggestions.map((c) => {
              const u = state.units.find((x) => x.id === c.unitId)!;
              return (
                <li key={c.unitId} className="flex flex-wrap items-center justify-between gap-2">
                  <span>{u.title} <span className="text-sm text-red-700">({c.reason}, {hm(c.minutes)})</span></span>
                  <Btn variant="danger" onClick={() => { cut(u.id, true); toast(`Recortada: ${u.title}`); }}>Recortar</Btn>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {state.subjects.map((s) => {
        const stat = plan.stats.find((x) => x.subjectId === s.id);
        const prog = subjectProgress(state, s.id);
        const units = state.units.filter((u) => u.subjectId === s.id).sort((a, b) => a.order - b.order);
        const short = (stat?.missingMinutes ?? 0) > 0;
        return (
          <Card key={s.id}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="flex items-center gap-2 text-xl font-semibold"><span className="inline-block h-4 w-4 rounded-full" style={{ background: s.color }} />{s.name}</h2>
              <span className="text-slate-600">Examen: <span className="first-letter:uppercase">{longDate(s.examDate)}</span>, {s.examTime}</span>
            </div>
            {s.material && <p className="text-sm text-slate-500">Material: {s.material}</p>}
            <div className="mt-3 space-y-1">
              <div className="flex justify-between text-sm"><span>Hecho {prog.pct} %</span><span>{hm(prog.done)} de {hm(prog.total)}</span></div>
              <Bar value={prog.done} max={prog.total} color={s.color} />
            </div>
            {stat && (
              <div className={`mt-3 rounded-xl p-3 ${short ? 'bg-red-50 text-red-800' : 'bg-slate-50'}`}>
                Pendiente: <b>{hm(stat.pendingMinutes)}</b> · Hueco útil hasta el examen: <b>{hm(stat.availableMinutes)}</b>
                {short && <div className="font-semibold">⚠ No cabe: faltan {hm(stat.missingMinutes)}</div>}
                {stat.missingOptionalMinutes > 0 && <div className="text-sm">Opcionales sin hueco: {hm(stat.missingOptionalMinutes)}</div>}
              </div>
            )}
            <ul className="mt-3 divide-y divide-slate-100">
              {units.map((u) => <UnitRow key={u.id} u={u} start={start.get(u.id)} finish={finish.get(u.id)} onToggle={() => toggleDone(u)} onUncut={() => cut(u.id, false)} />)}
            </ul>
          </Card>
        );
      })}

      {loose.length > 0 && (
        <Card>
          <H2>Tareas sueltas</H2>
          <ul className="divide-y divide-slate-100">
            {loose.map((u) => <UnitRow key={u.id} u={u} start={start.get(u.id)} finish={finish.get(u.id)} onToggle={() => toggleDone(u)} onUncut={() => cut(u.id, false)} />)}
          </ul>
        </Card>
      )}
    </div>
  );
}

function UnitRow({ u, start, finish, onToggle, onUncut }: { u: Unit; start?: string; finish?: string; onToggle: () => void; onUncut: () => void }) {
  const done = u.doneMinutes >= u.minutes;
  const rem = unitRemaining(u);
  const when = done ? 'Hecha' : u.cut ? 'Recortada' : finish
    ? (start && start !== finish ? `${shortDate(start)} → ${shortDate(finish)}` : shortDate(finish))
    : 'Sin hueco';
  return (
    <li className="flex items-start gap-3 py-2">
      <input type="checkbox" checked={done} onChange={onToggle} className="mt-1 h-6 w-6 shrink-0" aria-label={`Marcar ${u.title}`} />
      <div className="min-w-0 flex-1">
        <div className={done || u.cut ? 'text-slate-400 line-through' : ''}>{u.title}</div>
        <div className="flex flex-wrap gap-x-3 text-sm text-slate-500">
          <span>{PHASE_LABEL[u.phase]}</span>
          <span>{u.minutes} min{u.doneMinutes > 0 && !done ? ` (faltan ${rem})` : ''}</span>
          {u.place && <span>{PLACE_LABEL[u.place]}</span>}
          {u.optional && <span className="text-sky-700">opcional</span>}
        </div>
      </div>
      <div className={`shrink-0 text-right text-sm ${when === 'Sin hueco' ? 'font-semibold text-red-700' : 'text-slate-600'}`}>
        {when}
        {u.cut && <div><button className="text-sky-700 underline" onClick={onUncut}>Recuperar</button></div>}
      </div>
    </li>
  );
}
