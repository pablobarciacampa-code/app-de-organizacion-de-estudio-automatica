import { useState } from 'react';
import { useStore } from '../store';
import { addDays, mondayOf, parseDate, shortDate, WEEKDAYS, type ISODate } from '../planner/dates';
import { lockItem, moveItemToSlot, unlockItem } from '../planner/pins';
import type { PlanDay, PlanItem, StudySlot } from '../planner/types';
import { PLACE_LABEL } from '../planner/types';
import { Btn, MODE_LABEL, range, subjectColor, subjectShort } from '../ui';

export default function Semana() {
  const { plan, today, state } = useStore();
  const [monday, setMonday] = useState(mondayOf(today));
  const [showFixed, setShowFixed] = useState(false);
  const [moving, setMoving] = useState<PlanItem | null>(null);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const sunday = days[6];

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <Btn variant="ghost" onClick={() => setMonday(addDays(monday, -7))} aria-label="Semana anterior">◀</Btn>
        <div className="text-center text-xl font-semibold">Semana del {shortDate(monday)} al {shortDate(sunday)}</div>
        <Btn variant="ghost" onClick={() => setMonday(addDays(monday, 7))} aria-label="Semana siguiente">▶</Btn>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
        <label className="flex items-center gap-2"><input type="checkbox" checked={showFixed} onChange={(e) => setShowFixed(e.target.checked)} className="h-5 w-5" /> Ver bloques fijos</label>
        <span>Arrastra una tarea a otro hueco (o pulsa «Mover») para fijarla con 🔒.</span>
      </div>
      {moving && <MovePicker item={moving} days={days} onClose={() => setMoving(null)} />}
      <div className="grid gap-3 lg:grid-cols-7">
        {days.map((d) => {
          const pd = plan.days.find((x) => x.date === d);
          const log = state.logs[d];
          return (
            <div key={d} className={`rounded-2xl border bg-white p-2 ${d === today ? 'border-slate-800' : 'border-slate-200'}`}>
              <div className="mb-1 flex items-baseline justify-between px-1">
                <span className="font-semibold">{WEEKDAYS[(parseDate(d).getUTCDay() + 6) % 7]} {shortDate(d)}</span>
                {log?.closed && <span className="text-xs text-green-700">cerrado</span>}
              </div>
              {pd ? <DayColumn day={pd} showFixed={showFixed} onMove={setMoving} /> : (
                <div className="px-1 text-sm text-slate-400">{log?.closed ? `Estudiado: ${Math.round(log.studiedMinutes / 6) / 10} h` : 'Fuera del plan'}</div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function DayColumn({ day, showFixed, onMove }: { day: PlanDay; showFixed: boolean; onMove: (i: PlanItem) => void }) {
  const { state, plan, update, toast } = useStore();
  const [over, setOver] = useState<number | null>(null);
  const inSlot = (s: StudySlot, i: PlanItem) => i.start >= s.start && i.start < s.end;
  const outside = day.items.filter((i) => i.kind !== 'fijo' && !day.slots.some((s) => inSlot(s, i)));

  const drop = (slot: StudySlot, key: string) => {
    const item = findItem(key);
    if (!item) return;
    const r = moveItemToSlot(state, item, day.date, slot);
    if (r.error) toast(r.error); else { update(() => r.state); toast('Tarea movida y fijada 🔒'); }
  };
  const findItem = (key: string) => plan.days.flatMap((d) => d.items).find((i) => i.key === key);

  return (
    <div className="space-y-2">
      {MODE_LABEL[day.mode] && <div className="rounded-lg bg-amber-100 px-2 py-1 text-xs text-amber-900">{MODE_LABEL[day.mode]}</div>}
      {showFixed && day.items.filter((i) => i.kind === 'fijo').map((i) => (
        <div key={i.key} className="rounded-lg bg-slate-100 px-2 py-1 text-xs text-slate-500">{range(i)} {i.title}</div>
      ))}
      {outside.map((i) => <Chip key={i.key} item={i} onMove={onMove} />)}
      {day.slots.map((s, si) => (
        <div key={si}
          onDragOver={(e) => { e.preventDefault(); setOver(si); }}
          onDragLeave={() => setOver(null)}
          onDrop={(e) => { e.preventDefault(); setOver(null); drop(s, e.dataTransfer.getData('text/plain')); }}
          className={`rounded-xl border-2 border-dashed p-1 ${over === si ? 'border-slate-800 bg-slate-50' : 'border-slate-200'}`}>
          <div className="px-1 text-xs text-slate-500">{range(s)} · {s.placeName ?? PLACE_LABEL[s.place]}</div>
          <div className="space-y-1">
            {day.items.filter((i) => i.kind !== 'fijo' && inSlot(s, i)).map((i) => <Chip key={i.key} item={i} onMove={onMove} />)}
          </div>
        </div>
      ))}
      {day.slots.length === 0 && day.mode !== 'libre' && <div className="px-1 text-sm text-slate-400">Sin huecos</div>}
    </div>
  );
}

function Chip({ item, onMove }: { item: PlanItem; onMove: (i: PlanItem) => void }) {
  const { state, update } = useStore();
  const color = item.kind === 'recurrente' ? '#0f766e' : subjectColor(state, item.subjectId);
  const movable = item.kind === 'unidad' && !item.virtual;
  return (
    <div draggable={movable} onDragStart={(e) => e.dataTransfer.setData('text/plain', item.key)}
      className={`rounded-lg border-l-[6px] bg-slate-50 px-2 py-1 text-sm text-slate-900 ${movable ? 'cursor-grab' : ''} ${item.kind === 'examen' ? 'ring-2 ring-red-500' : ''}`}
      style={{ borderLeftColor: color }}>
      <div className="text-xs text-slate-500">{range(item)}{item.subjectId ? ` · ${subjectShort(state, item.subjectId)}` : ''}</div>
      <div className="leading-tight">{item.title}</div>
      {movable && (
        <div className="mt-1 flex gap-1">
          <button className="rounded bg-slate-200 px-2 text-xs" title={item.pinId ? 'Quitar candado' : 'Fijar con candado'}
            onClick={() => update((s) => (item.pinId ? unlockItem(s, item) : lockItem(s, item)))}>{item.pinId ? '🔒' : '🔓'}</button>
          <button className="rounded bg-slate-200 px-2 text-xs" onClick={() => onMove(item)}>Mover</button>
        </div>
      )}
    </div>
  );
}

function MovePicker({ item, days, onClose }: { item: PlanItem; days: ISODate[]; onClose: () => void }) {
  const { plan, state, update, toast } = useStore();
  const options = days.flatMap((d) => (plan.days.find((x) => x.date === d)?.slots ?? []).map((s) => ({ d, s })));
  return (
    <div className="rounded-2xl border border-slate-300 bg-white p-3 shadow">
      <div className="mb-2 font-semibold">Mover «{item.title}» a…</div>
      <div className="grid max-h-72 gap-1 overflow-y-auto sm:grid-cols-2">
        {options.map(({ d, s }, k) => (
          <Btn key={k} className="text-left" onClick={() => {
            const r = moveItemToSlot(state, item, d, s);
            if (r.error) toast(r.error); else { update(() => r.state); toast('Tarea movida y fijada 🔒'); onClose(); }
          }}>{WEEKDAYS[(parseDate(d).getUTCDay() + 6) % 7]} {shortDate(d)} · {range(s)} · {s.placeName ?? PLACE_LABEL[s.place]}</Btn>
        ))}
      </div>
      <Btn variant="ghost" className="mt-2" onClick={onClose}>Cancelar</Btn>
    </div>
  );
}
