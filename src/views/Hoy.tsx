import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { addDays, longDate, shortDate, toHHMM } from '../planner/dates';
import { closeDay, reopenDay, setCrooked } from '../planner/balance';
import { generatePlan, isStudy, parseItemKey, planMinutes } from '../planner/planner';
import type { AppState, Check, PlanDay, PlanItem } from '../planner/types';
import { Btn, Card, MODE_LABEL, hm, placeText, range, subjectColor, subjectShort } from '../ui';

export default function Hoy() {
  const { state, plan, today, update, toast } = useStore();
  const [date, setDate] = useState(today);
  const [balance, setBalance] = useState(false);
  const day = plan.days.find((d) => d.date === date);
  const log = state.logs[date];
  const checks = state.checks[date] ?? {};
  const missing = plan.stats.filter((s) => s.missingMinutes > 0);

  const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
  /** Hoy: marcar «No hecha» o «A medias» replanifica desde este momento. */
  const withReplan = (s: AppState): AppState =>
    date === today ? { ...s, replanAt: { ...(s.replanAt ?? {}), [today]: Math.max(nowMin(), s.replanAt?.[today] ?? 0) } } : s;

  /** Dice dónde ha ido a parar lo que falta de una unidad. */
  const whereNext = (s: AppState, unitId: string, title: string) => {
    const p = generatePlan(s, today);
    const next = p.days.flatMap((d) => d.items).find((i) => i.unitId === unitId && !i.virtual);
    toast(next
      ? `«${title}» se ha vuelto a colocar: ${next.date === today ? 'hoy' : shortDate(next.date)} a las ${toHHMM(next.start)}`
      : `«${title}» no cabe antes del examen: mira «Asignaturas»`);
  };

  const setCheck = (item: PlanItem, c: Check | null) => {
    const key = item.key;
    const prev = checks[key];
    const full = item.virtual ? (prev?.minutes ?? item.end - item.start) : item.end - item.start;
    const pk = parseItemKey(date, key);
    const info = item.unitId && pk ? { minutes: full, unitId: item.unitId, start: pk.start } : {};
    const replan = !!c && c.status !== 'hecha' && !!item.unitId;
    let next: AppState | null = null;
    update((s) => {
      const dayChecks = { ...(s.checks[date] ?? {}) };
      if (c) dayChecks[key] = { ...c, ...info }; else delete dayChecks[key];
      const n = { ...s, checks: { ...s.checks, [date]: dayChecks } };
      next = replan ? withReplan(n) : n;
      return next;
    });
    if (replan && next && item.unitId) whereNext(next, item.unitId, item.title);
  };
  /** Bloques marcados «No hecha» hoy: ya no están en el plan de hoy, se han vuelto a colocar. */
  const notDone = Object.entries(checks).filter(([k, c]) => c.status === 'no' && !day?.items.some((i) => i.key === k))
    .map(([k, c]) => {
      const pk = parseItemKey(date, k);
      const u = state.units.find((x) => x.id === (c.unitId ?? pk?.unitId));
      return u && pk ? { key: k, start: pk.start, minutes: c.minutes, title: u.title, subjectId: u.subjectId } : null;
    }).filter((x): x is NonNullable<typeof x> => !!x);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Btn variant="ghost" onClick={() => setDate(addDays(date, -1))} aria-label="Día anterior">◀</Btn>
        <div className="text-center">
          <div className="text-2xl font-semibold first-letter:uppercase">{date === today ? 'Hoy' : longDate(date)}</div>
          {date === today && <div className="text-slate-500 first-letter:uppercase">{longDate(date)}</div>}
        </div>
        <Btn variant="ghost" onClick={() => setDate(addDays(date, 1))} aria-label="Día siguiente">▶</Btn>
      </div>
      {date !== today && <div className="text-center"><Btn variant="ghost" onClick={() => setDate(today)}>Volver a hoy</Btn></div>}

      {missing.length > 0 && date === today && (
        <Card className="border-red-300 bg-red-50">
          <div className="font-semibold text-red-800">No cabe todo antes de los exámenes</div>
          <ul className="mt-1 text-red-800">
            {missing.map((m) => <li key={m.subjectId}>{subjectShort(state, m.subjectId)}: faltan {hm(m.missingMinutes)}</li>)}
          </ul>
          <div className="mt-1 text-sm text-red-700">Mira las propuestas de recorte en «Asignaturas».</div>
        </Card>
      )}

      {log?.closed ? (
        <ClosedDay date={date} />
      ) : !day ? (
        <Card>No hay plan para este día.</Card>
      ) : (
        <>
          {MODE_LABEL[day.mode] && <div className="rounded-xl bg-amber-100 px-4 py-2 font-medium text-amber-900">{MODE_LABEL[day.mode]}</div>}
          <div className="space-y-2">
            {day.items.length === 0 && <Card>Sin bloques este día.</Card>}
            {day.items.map((i) => <ItemRow key={i.key} item={i} check={checks[i.key]} onCheck={(c) => setCheck(i, c)} />)}
          </div>
          {notDone.length > 0 && (
            <div className="space-y-1">
              <div className="text-sm font-medium text-slate-500">No hecho hoy (ya está recolocado en otro momento)</div>
              {notDone.map((n) => (
                <div key={n.key} className="flex flex-wrap items-center gap-x-3 rounded-xl bg-slate-100 px-4 py-2 text-slate-500">
                  <span className="w-28 shrink-0 tabular-nums line-through">{toHHMM(n.start)}{n.minutes ? `–${toHHMM(n.start + n.minutes)}` : ''}</span>
                  <span className="flex-1 line-through">{n.subjectId ? `${subjectShort(state, n.subjectId)} · ` : ''}{n.title}</span>
                  <Btn variant="ghost" onClick={() => update((s) => {
                    const dc = { ...(s.checks[date] ?? {}) }; delete dc[n.key];
                    return { ...s, checks: { ...s.checks, [date]: dc } };
                  })}>Deshacer</Btn>
                </div>
              ))}
            </div>
          )}
          <div className="flex flex-wrap gap-2 pt-2">
            <Btn variant="primary" className="flex-1 py-3 text-lg" onClick={() => setBalance(true)}>🌙 Balance de la Noche</Btn>
            <Btn onClick={() => {
              if (date !== today) { toast('Solo se puede replanificar el día de hoy'); return; }
              update(withReplan);
              toast(`Replanificado desde las ${toHHMM(nowMin())}: lo que no has marcado como hecho antes de esta hora se vuelve a colocar`);
            }}>↻ Replanificar</Btn>
          </div>
          {balance && <Balance day={day} onClose={() => setBalance(false)} onDone={() => {
            setBalance(false);
            toast('Día cerrado: lo no hecho se ha recolocado desde mañana');
          }} />}
        </>
      )}
      {date === today && !log?.closed && day && (
        <div className="text-center text-slate-500">Previsto hoy: {hm(planMinutes(day))} de estudio</div>
      )}
    </div>
  );
}

function ItemRow({ item, check, onCheck }: { item: PlanItem; check?: Check; onCheck: (c: Check | null) => void }) {
  const { state } = useStore();
  const [asking, setAsking] = useState(false);
  const [missing, setMissing] = useState(String(check?.missing ?? Math.round((item.end - item.start) / 2)));
  const fixed = item.kind === 'fijo';
  const exam = item.kind === 'examen';
  const color = item.kind === 'recurrente' ? '#0f766e' : subjectColor(state, item.subjectId);
  // En un trozo ya hecho hoy, la duración completa es la del bloque original
  const len = item.virtual ? (check?.minutes ?? item.end - item.start) : item.end - item.start;

  if (fixed) {
    return (
      <div className="flex items-center gap-3 rounded-xl bg-slate-100 px-4 py-2 text-slate-500">
        <span className="w-28 shrink-0 tabular-nums">{range(item)}</span>
        <span>{item.title}{item.placeName ? ` · ${item.placeName}` : ''}</span>
      </div>
    );
  }
  const status = check?.status;
  return (
    <div className={`rounded-xl border-l-8 bg-white px-4 py-3 shadow-sm ${exam ? 'ring-2 ring-red-400' : ''}`} style={{ borderLeftColor: color }}>
      <div className="flex flex-wrap items-baseline gap-x-3">
        <span className="w-28 shrink-0 font-semibold tabular-nums">{range(item)}</span>
        <span className="text-sm text-slate-500">{placeText(item)}{item.subjectId ? ` · ${subjectShort(state, item.subjectId)}` : ''}</span>
        {item.pinId && <span title="Fijada con candado">🔒</span>}
      </div>
      <div className={`mt-1 text-lg ${status === 'hecha' ? 'text-slate-400 line-through' : ''}`}>{item.title}</div>
      {isStudy(item) && (
        <div className="mt-2 flex flex-wrap gap-2">
          <Btn className={status === 'hecha' ? '!bg-green-700 !text-white' : ''} onClick={() => onCheck(status === 'hecha' ? null : { status: 'hecha' })}>✓ Hecha</Btn>
          <Btn className={status === 'medias' ? '!bg-amber-500 !text-white' : ''} onClick={() => setAsking(true)}>
            ½ A medias{status === 'medias' ? ` (faltan ${check?.missing} min)` : ''}
          </Btn>
          <Btn className={status === 'no' ? '!bg-slate-700 !text-white' : ''} onClick={() => onCheck(status === 'no' ? null : { status: 'no' })}>✗ No hecha</Btn>
        </div>
      )}
      {asking && (
        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 p-3">
          <label className="flex items-center gap-2">¿Cuántos minutos faltan?
            <input type="number" inputMode="numeric" min={0} max={len} value={missing} onChange={(e) => setMissing(e.target.value)}
              className="w-24 rounded-lg border border-slate-300 px-2 py-1" />
          </label>
          <Btn variant="primary" onClick={() => {
            const m = Math.max(0, Math.min(len, Number(missing) || 0));
            onCheck(m === 0 ? { status: 'hecha' } : m >= len ? { status: 'no' } : { status: 'medias', missing: m });
            setAsking(false);
          }}>Guardar</Btn>
          <Btn variant="ghost" onClick={() => setAsking(false)}>Cancelar</Btn>
        </div>
      )}
    </div>
  );
}

/** Minutos hechos de un bloque según lo marcado */
export function doneFromCheck(item: PlanItem, c?: Check): number {
  const len = item.end - item.start;
  if (!c) return 0;
  if (item.virtual) return c.status === 'no' ? 0 : len; // ya dura justo lo hecho
  if (c.status === 'hecha') return len;
  if (c.status === 'medias') return Math.max(0, len - (c.missing ?? 0));
  return 0;
}

function Balance({ day, onClose, onDone }: { day: PlanDay; onClose: () => void; onDone: () => void }) {
  const { state, update } = useStore();
  const checks = state.checks[day.date] ?? {};
  const study = day.items.filter(isStudy);
  const computed = useMemo(() => study.reduce((a, i) => a + doneFromCheck(i, checks[i.key]), 0), [study, checks]);
  const [hours, setHours] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const crooked = !!state.logs[day.date]?.crooked;
  const shownHours = hours ?? String(Math.round((computed / 60) * 100) / 100);

  const close = () => {
    const entries = study.map((i) => ({ key: i.key, doneMinutes: doneFromCheck(i, checks[i.key]) }));
    const studied = Math.round((Number(shownHours.replace(',', '.')) || 0) * 60);
    update((s) => closeDay(s, day, entries, studied, note));
    onDone();
  };

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-3xl bg-white p-5 sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-2xl font-semibold">🌙 Balance de la Noche</h2>
          <Btn variant="ghost" onClick={onClose} aria-label="Cerrar">✕</Btn>
        </div>
        <p className="mb-2 first-letter:uppercase text-slate-500">{longDate(day.date)}</p>
        <ul className="mb-4 divide-y divide-slate-100">
          {study.map((i) => {
            const c = checks[i.key];
            const label = !c ? 'Sin marcar (cuenta como no hecha)' : c.status === 'hecha' ? 'Hecha' : c.status === 'medias' ? `A medias: faltan ${c.missing} min` : 'No hecha';
            return (
              <li key={i.key} className="py-2">
                <div className="font-medium">{i.title}</div>
                <div className="text-sm text-slate-500">{range(i)} · {label}</div>
              </li>
            );
          })}
          {study.length === 0 && <li className="py-2 text-slate-500">No había estudio previsto.</li>}
        </ul>
        <div className="mb-3 rounded-xl bg-slate-50 p-3">
          <div>Previsto: <b>{hm(planMinutes(day))}</b> · Según lo marcado: <b>{hm(computed)}</b></div>
          <label className="mt-2 flex items-center gap-2">Horas estudiadas
            <input type="text" inputMode="decimal" value={shownHours} onChange={(e) => setHours(e.target.value)}
              className="w-24 rounded-lg border border-slate-300 px-2 py-1 text-lg" />
            h
          </label>
        </div>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Nota del día (opcional)"
          className="mb-3 w-full rounded-xl border border-slate-300 p-3" rows={2} />
        <div className="flex flex-wrap gap-2">
          <Btn className={crooked ? '!bg-amber-500 !text-white' : ''} onClick={() => update((s) => setCrooked(s, day.date, !crooked))}>
            {crooked ? '✓ Día torcido' : 'Día torcido'}
          </Btn>
          <Btn variant="primary" className="flex-1" onClick={close}>Cerrar el día y replanificar</Btn>
        </div>
        <p className="mt-2 text-sm text-slate-500">
          «Día torcido» deja como objetivo solo la siguiente unidad de la asignatura del examen más cercano y el Anki; el resto se recoloca.
        </p>
      </div>
    </div>
  );
}

function ClosedDay({ date }: { date: string }) {
  const { state, update, toast } = useStore();
  const log = state.logs[date];
  return (
    <Card>
      <div className="text-lg font-semibold">Día cerrado {log.crooked ? '(día torcido)' : ''}</div>
      <div className="mt-1">Estudiado: <b>{hm(log.studiedMinutes)}</b> de {hm(log.plannedMinutes)} previstas</div>
      <ul className="mt-2 space-y-1">
        {log.items.map((i) => (
          <li key={i.key} className={i.doneMinutes >= i.plannedMinutes ? 'text-green-800' : i.doneMinutes ? 'text-amber-800' : 'text-slate-500'}>
            {i.doneMinutes >= i.plannedMinutes ? '✓' : i.doneMinutes ? '½' : '✗'} {i.title} ({i.doneMinutes}/{i.plannedMinutes} min)
          </li>
        ))}
      </ul>
      {log.note && <p className="mt-2 italic text-slate-600">{log.note}</p>}
      <Btn className="mt-3" onClick={() => { update((s) => reopenDay(s, date)); toast('Día reabierto'); }}>Reabrir el día</Btn>
    </Card>
  );
}
