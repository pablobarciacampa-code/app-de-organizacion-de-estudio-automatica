import { download } from './exporters';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { AppState, Plan, PlanItem } from '../planner/types';
import { PLACE_LABEL } from '../planner/types';
import { addDays, longDate, mondayOf, shortDate, toHHMM } from '../planner/dates';

// PDF: A4, Times, una tabla por semana
function rowFor(state: AppState, i: PlanItem): string[] {
  const subj = state.subjects.find((s) => s.id === i.subjectId);
  const where = i.placeName ?? (i.place ? PLACE_LABEL[i.place] : '');
  return [`${toHHMM(i.start)}-${toHHMM(i.end)}`, where, subj?.short ?? (i.kind === 'recurrente' ? 'Anki' : i.kind === 'unidad' ? 'Tarea' : ''), i.title];
}

export function exportPDF(plan: Plan, state: AppState, includeFixed = false) {
  const doc = new jsPDF({ format: 'a4', unit: 'mm' });
  doc.setFont('times', 'normal');
  if (!plan.days.length) { doc.text('No hay plan.', 20, 20); return download('plan-estudio.pdf', doc.output('arraybuffer'), 'application/pdf'); }
  let first = true;
  for (let mon = mondayOf(plan.from); mon <= plan.to; mon = addDays(mon, 7)) {
    const sun = addDays(mon, 6);
    const days = plan.days.filter((d) => d.date >= mon && d.date <= sun);
    if (!first) doc.addPage();
    first = false;
    doc.setFont('times', 'bold');
    doc.setFontSize(16);
    doc.text(`Plan de estudio · Semana del ${shortDate(mon)} al ${shortDate(sun)}`, 14, 16);
    const body: (string | { content: string; colSpan?: number; styles?: object })[][] = [];
    for (const d of days) {
      const items = d.items.filter((i) => includeFixed || i.kind !== 'fijo');
      body.push([{ content: longDate(d.date).replace(/^./, (c) => c.toUpperCase()) + (d.mode === 'libre' ? ' · día libre' : ''), colSpan: 4, styles: { fontStyle: 'bold', fillColor: [235, 235, 235] } }]);
      if (!items.length) body.push([{ content: d.mode === 'libre' ? 'Libre' : 'Sin estudio previsto', colSpan: 4 }]);
      for (const i of items) {
        const r = rowFor(state, i);
        body.push(i.kind === 'examen' ? r.map((c) => ({ content: c, styles: { fontStyle: 'bold' } })) as never : r);
      }
    }
    autoTable(doc, {
      startY: 22,
      head: [['Hora', 'Sitio', 'Asignatura', 'Tarea']],
      body,
      styles: { font: 'times', fontSize: 10, cellPadding: 1.5 },
      headStyles: { font: 'times', fontStyle: 'bold', fillColor: [60, 60, 60] },
      columnStyles: { 0: { cellWidth: 24 }, 1: { cellWidth: 34 }, 2: { cellWidth: 28 } },
      margin: { left: 14, right: 14 },
    });
  }
  return download('plan-estudio.pdf', doc.output('arraybuffer'), 'application/pdf');
}
