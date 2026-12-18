import { useStore } from '../store';
import { addDays, mondayOf, shortDate } from '../planner/dates';
import { Card, hm, subjectShort } from '../ui';

export default function Objetivos() {
  const { state, plan, update } = useStore();
  if (!plan.days.length) return <Card>No queda nada por planificar.</Card>;
  const weeks: string[] = [];
  for (let m = mondayOf(plan.from); m <= plan.to; m = addDays(m, 7)) weeks.push(m);

  return (
    <div className="space-y-4">
      {weeks.map((mon) => {
        const sun = addDays(mon, 6);
        const days = plan.days.filter((d) => d.date >= mon && d.date <= sun);
        const items = days.flatMap((d) => d.items);
        const subjects = [...state.subjects.map((s) => s.id), ''];
        const total = items.filter((i) => i.kind === 'unidad' || i.kind === 'repaso-ligero' || i.kind === 'recurrente')
          .reduce((a, i) => a + i.end - i.start, 0);
        const exams = items.filter((i) => i.kind === 'examen');
        return (
          <Card key={mon}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-xl font-semibold">Semana del {shortDate(mon)} al {shortDate(sun)}</h2>
              <span className="text-slate-600">Previsto: <b>{hm(total)}</b></span>
            </div>
            {exams.length > 0 && <div className="mt-1 font-medium text-red-700">{exams.map((e) => `${e.title.replace('EXAMEN · ', 'Examen de ')} (${shortDate(e.date)})`).join(' · ')}</div>}
            <div className="mt-3 space-y-3">
              {subjects.map((sid) => {
                const mine = items.filter((i) => i.kind === 'unidad' && (i.subjectId ?? '') === sid);
                if (!mine.length) return null;
                const minutes = mine.reduce((a, i) => a + i.end - i.start, 0);
                const finished = mine.filter((i) => i.finishesUnit);
                const color = state.subjects.find((s) => s.id === sid)?.color ?? '#64748b';
                return (
                  <div key={sid || 'sueltas'} className="border-l-4 pl-3" style={{ borderColor: color }}>
                    <div className="flex justify-between font-semibold"><span>{sid ? subjectShort(state, sid) : 'Tareas sueltas'}</span><span>{hm(minutes)}</span></div>
                    {finished.length ? (
                      <ul className="list-disc pl-5 text-slate-700">
                        {finished.map((i) => <li key={i.key}>{state.units.find((u) => u.id === i.unitId)?.title}</li>)}
                      </ul>
                    ) : <div className="text-sm text-slate-500">Avanzar sin terminar ninguna unidad</div>}
                  </div>
                );
              })}
            </div>
            <label className="mt-4 block">
              <span className="font-medium">Prueba del domingo</span>
              <textarea rows={3} value={state.weekTests[mon] ?? ''} placeholder="¿Cómo comprobarás el domingo que lo has conseguido?"
                onChange={(e) => update((s) => ({ ...s, weekTests: { ...s.weekTests, [mon]: e.target.value } }))}
                className="mt-1 w-full rounded-xl border border-slate-300 p-3" />
            </label>
          </Card>
        );
      })}
    </div>
  );
}
