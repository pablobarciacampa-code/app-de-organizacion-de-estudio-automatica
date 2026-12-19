import type { AppState, Plan } from '../planner/types';
import { PLACE_LABEL } from '../planner/types';
import { toHHMM } from '../planner/dates';
import { normalize } from '../db';
import { claudeCap, inClaude } from '../claude';

/** Descarga un archivo. Dentro de Claude usa su permiso de descargas (pide confirmación); fuera, el navegador. */
export async function download(name: string, data: BlobPart, type: string): Promise<boolean> {
  if (inClaude()) {
    const dl = await claudeCap<{ save: (r: { filename: string; data: Blob }) => Promise<unknown> }>('downloads');
    if (!dl) return false;
    try { await dl.save({ filename: name, data: new Blob([data], { type }) }); return true; } catch { return false; }
  }
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

// ---------- JSON ----------
export function exportJSON(state: AppState, name?: string) {
  return download(name ?? `estudio-copia-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(state, null, 2), 'application/json');
}

export async function importJSON(file: File): Promise<AppState> {
  const data = JSON.parse(await file.text());
  if (data?.version !== 2 || !Array.isArray(data.units) || !Array.isArray(data.subjects)) {
    throw new Error('El archivo no es una copia de seguridad de esta app.');
  }
  return normalize(data);
}

// ---------- .ics ----------
const icsDate = (d: string, min: number) => `${d.replaceAll('-', '')}T${toHHMM(min).replace(':', '')}00`;
const icsText = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

/** Parte líneas de más de 75 bytes (RFC 5545) */
function fold(line: string): string {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const out: string[] = [];
  let cur = '';
  for (const ch of line) {
    const limit = out.length ? 74 : 75;
    if (enc.encode(cur + ch).length > limit) { out.push(cur); cur = ''; }
    cur += ch;
  }
  out.push(cur);
  return out.join('\r\n ');
}

export function buildICS(plan: Plan, state: AppState): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//app-estudio//ES', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Plan de estudio',
    'X-WR-TIMEZONE:Europe/Madrid',
    'BEGIN:VTIMEZONE', 'TZID:Europe/Madrid',
    'BEGIN:DAYLIGHT', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0200', 'TZNAME:CEST', 'DTSTART:19700329T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'END:DAYLIGHT',
    'BEGIN:STANDARD', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0100', 'TZNAME:CET', 'DTSTART:19701025T030000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'END:STANDARD',
    'END:VTIMEZONE'];
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  for (const d of plan.days) {
    for (const i of d.items) {
      if (i.kind === 'fijo') continue;
      const subj = state.subjects.find((s) => s.id === i.subjectId);
      const summary = i.kind === 'examen' ? i.title : `${subj ? subj.short + ': ' : ''}${i.title}`;
      lines.push('BEGIN:VEVENT', `UID:${i.key}@app-estudio`, `DTSTAMP:${stamp}`,
        `DTSTART;TZID=Europe/Madrid:${icsDate(d.date, i.start)}`, `DTEND;TZID=Europe/Madrid:${icsDate(d.date, i.end)}`,
        `SUMMARY:${icsText(summary)}`);
      const where = i.placeName ?? (i.place ? PLACE_LABEL[i.place] : '');
      if (where) lines.push(`LOCATION:${icsText(where)}`);
      lines.push('END:VEVENT');
    }
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n');
}

export function exportICS(plan: Plan, state: AppState) {
  download('plan-estudio.ics', buildICS(plan, state), 'text/calendar');
}

// ---------- PDF: se carga solo al usarlo ----------
export async function exportPDF(plan: Plan, state: AppState, includeFixed = false) {
  const m = await import('./pdf');
  m.exportPDF(plan, state, includeFixed);
}
