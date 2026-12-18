// Balance de la Noche: aplicar lo hecho a las unidades y cerrar el día (o deshacerlo).
import type { ISODate } from './dates';
import type { AppState, DayLog, DayLogItem, PlanDay } from './types';
import { planMinutes } from './planner';

export interface BalanceEntry {
  key: string;
  /** Minutos realmente hechos de ese bloque (0 = no hecho) */
  doneMinutes: number;
}

/** Cierra el día: suma lo hecho a cada unidad. Lo no hecho se queda pendiente y el plan lo recoloca solo. */
export function closeDay(
  state: AppState, day: PlanDay, entries: BalanceEntry[], studiedMinutes: number, note = '',
): AppState {
  const done = new Map(entries.map((e) => [e.key, e.doneMinutes]));
  const items: DayLogItem[] = day.items
    .filter((i) => i.kind === 'unidad' || i.kind === 'recurrente' || i.kind === 'repaso-ligero')
    .map((i) => ({
      key: i.key, unitId: i.unitId, subjectId: i.subjectId, title: i.title,
      plannedMinutes: i.end - i.start,
      doneMinutes: Math.max(0, Math.min(done.get(i.key) ?? 0, 24 * 60)),
    }));
  const add = new Map<string, number>();
  for (const it of items) if (it.unitId && it.doneMinutes > 0) add.set(it.unitId, (add.get(it.unitId) ?? 0) + it.doneMinutes);

  const prev = state.logs[day.date];
  const log: DayLog = {
    date: day.date,
    crooked: prev?.crooked ?? false,
    closed: true,
    plannedMinutes: planMinutes(day),
    studiedMinutes,
    note,
    items,
  };
  return {
    ...state,
    units: state.units.map((u) => (add.has(u.id) ? { ...u, doneMinutes: u.doneMinutes + add.get(u.id)! } : u)),
    logs: { ...state.logs, [day.date]: log },
  };
}

/** Reabre un día cerrado y resta lo que se había sumado a las unidades. */
export function reopenDay(state: AppState, date: ISODate): AppState {
  const log = state.logs[date];
  if (!log?.closed) return state;
  const sub = new Map<string, number>();
  for (const it of log.items) if (it.unitId && it.doneMinutes > 0) sub.set(it.unitId, (sub.get(it.unitId) ?? 0) + it.doneMinutes);
  return {
    ...state,
    units: state.units.map((u) => (sub.has(u.id) ? { ...u, doneMinutes: Math.max(0, u.doneMinutes - sub.get(u.id)!) } : u)),
    logs: { ...state.logs, [date]: { ...log, closed: false } },
  };
}

export function setCrooked(state: AppState, date: ISODate, crooked: boolean): AppState {
  const prev = state.logs[date];
  const log: DayLog = prev
    ? { ...prev, crooked }
    : { date, crooked, closed: false, plannedMinutes: 0, studiedMinutes: 0, note: '', items: [] };
  return { ...state, logs: { ...state.logs, [date]: log } };
}
