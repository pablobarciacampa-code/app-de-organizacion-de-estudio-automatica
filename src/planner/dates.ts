// Fechas como texto 'AAAA-MM-DD' y horas como minutos desde medianoche.
// Todo se calcula en UTC para que no influya la zona horaria del dispositivo.

export type ISODate = string;

export function parseDate(d: ISODate): Date {
  const [y, m, day] = d.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, day));
}

export function formatDate(dt: Date): ISODate {
  return dt.toISOString().slice(0, 10);
}

export function addDays(d: ISODate, n: number): ISODate {
  const dt = parseDate(d);
  dt.setUTCDate(dt.getUTCDate() + n);
  return formatDate(dt);
}

export function diffDays(a: ISODate, b: ISODate): number {
  return Math.round((parseDate(a).getTime() - parseDate(b).getTime()) / 86400000);
}

/** 0 = lunes … 6 = domingo */
export function weekday(d: ISODate): number {
  return (parseDate(d).getUTCDay() + 6) % 7;
}

export function mondayOf(d: ISODate): ISODate {
  return addDays(d, -weekday(d));
}

export function dateRange(from: ISODate, to: ISODate): ISODate[] {
  const out: ISODate[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export function todayLocal(now: Date = new Date()): ISODate {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function toMin(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + (m || 0);
}

export function toHHMM(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export const WEEKDAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
export const WEEKDAYS_SHORT = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

export function longDate(d: ISODate): string {
  const dt = parseDate(d);
  return `${WEEKDAYS[weekday(d)].toLowerCase()} ${dt.getUTCDate()} de ${MONTHS[dt.getUTCMonth()]}`;
}

export function shortDate(d: ISODate): string {
  const dt = parseDate(d);
  return `${dt.getUTCDate()}/${dt.getUTCMonth() + 1}`;
}

export function hours(min: number): string {
  const h = min / 60;
  return `${(Math.round(h * 10) / 10).toLocaleString('es-ES')} h`;
}
