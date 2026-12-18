import type { ButtonHTMLAttributes, ReactNode } from 'react';
import type { AppState, DayMode, PlanItem } from './planner/types';
import { PLACE_LABEL } from './planner/types';
import { toHHMM } from './planner/dates';

export function Btn({ variant = 'normal', className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'normal' | 'primary' | 'danger' | 'ghost' }) {
  const v = {
    normal: 'bg-white border border-slate-300 text-slate-800 hover:bg-slate-50',
    primary: 'bg-slate-800 text-white hover:bg-slate-700',
    danger: 'bg-white border border-red-300 text-red-700 hover:bg-red-50',
    ghost: 'text-slate-600 hover:bg-slate-100',
  }[variant];
  return <button {...p} className={`rounded-xl px-4 py-2 font-medium disabled:opacity-40 ${v} ${className}`} />;
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-slate-200 bg-white p-4 shadow-sm ${className}`}>{children}</section>;
}

export function H2({ children }: { children: ReactNode }) {
  return <h2 className="mb-3 text-2xl font-semibold text-slate-800">{children}</h2>;
}

export const range = (i: { start: number; end: number }) => `${toHHMM(i.start)}–${toHHMM(i.end)}`;

export function subjectColor(state: AppState, sid?: string): string {
  if (!sid) return '#64748b';
  return state.subjects.find((s) => s.id === sid)?.color ?? '#64748b';
}

export function subjectShort(state: AppState, sid?: string): string {
  if (!sid) return 'Tarea';
  return state.subjects.find((s) => s.id === sid)?.short ?? sid;
}

export function placeText(i: PlanItem): string {
  if (i.placeName) return i.placeName;
  return i.place ? PLACE_LABEL[i.place] : '';
}

export const MODE_LABEL: Record<DayMode, string> = {
  normal: '',
  libre: 'Día libre',
  manana: 'Solo mañana',
  vispera: 'Víspera de examen: solo repaso ligero',
  examen: 'Día de examen',
  torcido: 'Día torcido: solo lo mínimo',
};

export function hm(min: number): string {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

export function Bar({ value, max, color = '#334155', danger = false }: { value: number; max: number; color?: string; danger?: boolean }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100" role="meter" aria-valuenow={value} aria-valuemax={max}>
      <div className="h-full rounded-full" style={{ width: `${pct}%`, background: danger ? '#b91c1c' : color }} />
    </div>
  );
}
