// Candados: fijar un trozo en su sitio, moverlo a otro hueco o soltarlo.
import type { AppState, PlanItem, StudySlot } from './types';
import type { ISODate } from './dates';

const newId = () => `pin-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

export function lockItem(state: AppState, item: PlanItem): AppState {
  if (!item.unitId || item.pinId) return state;
  return { ...state, pins: [...state.pins, { id: newId(), unitId: item.unitId, date: item.date, start: item.start, minutes: item.end - item.start }] };
}

export function unlockItem(state: AppState, item: PlanItem): AppState {
  if (!item.pinId) return state;
  return { ...state, pins: state.pins.filter((p) => p.id !== item.pinId) };
}

/**
 * Mueve un trozo a un hueco y lo fija con candado. Se coloca en el primer tramo libre del hueco
 * (sin pisar otros trozos fijados). Devuelve un error si no cabe ni el trozo mínimo.
 */
export function moveItemToSlot(state: AppState, item: PlanItem, date: ISODate, slot: StudySlot): { state: AppState; error?: string } {
  if (!item.unitId) return { state, error: 'Solo se pueden mover unidades de estudio.' };
  const pins = state.pins.filter((p) => p.id !== item.pinId);
  const busy = pins.filter((p) => p.date === date).map((p) => [p.start, p.start + p.minutes] as const).sort((a, b) => a[0] - b[0]);
  const len = item.end - item.start;
  const minLen = Math.min(len, state.settings.minChunk);
  let t = slot.start;
  for (const [a, b] of [...busy, [slot.end, slot.end] as const]) {
    if (b <= t) continue;
    const gapEnd = Math.min(a, slot.end);
    if (gapEnd - t >= minLen) {
      const minutes = Math.min(len, gapEnd - t);
      return { state: { ...state, pins: [...pins, { id: newId(), unitId: item.unitId, date, start: t, minutes }] } };
    }
    t = Math.max(t, b);
    if (t >= slot.end) break;
  }
  return { state, error: 'Ese hueco ya está lleno de tareas fijadas.' };
}
