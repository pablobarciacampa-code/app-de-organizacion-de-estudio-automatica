import { useRef, useState, type ReactNode } from 'react';
import { useStore } from '../store';
import { toHHMM, toMin, WEEKDAYS } from '../planner/dates';
import { seedState } from '../planner/seed';
import {
  PHASE_LABEL, PLACE_LABEL, type AppState, type DayException, type Phase, type Place, type PlaceOverride,
  type ScheduleBlock, type Subject, type SubjectPlace, type Unit, type WeekSet,
} from '../planner/types';
import { exportICS, exportJSON, exportPDF, importJSON } from '../export/exporters';
import { Btn } from '../ui';
import { ask, notify } from '../dialog';

const input = 'rounded-lg border border-slate-300 px-2 py-1 bg-white';
const uid = (p: string) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

function Section({ title, children, open = false }: { title: string; children: ReactNode; open?: boolean }) {
  return (
    <details open={open} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <summary className="cursor-pointer text-xl font-semibold">{title}</summary>
      <div className="mt-3 space-y-3">{children}</div>
    </details>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="flex flex-col gap-1 text-sm text-slate-600"><span>{label}</span>{children}</label>;
}

export default function Config() {
  return (
    <div className="space-y-3">
      <Datos />
      <Asignaturas />
      <Unidades />
      <Semana />
      <Especiales />
      <Reglas />
      <Fijados />
    </div>
  );
}

// ---------- Datos ----------
const SYNC_TEXT: Record<string, string> = {
  local: 'Datos guardados en este navegador.',
  conectando: 'Conectando con tu cuenta de Claude…',
  nube: '☁️ Guardado en tu cuenta de Claude.',
  guardando: '☁️ Guardando en tu cuenta de Claude…',
  'sin-conexion': '⚠️',
  error: '⚠️',
};

function Datos() {
  const { state, plan, replace, toast, sync } = useStore();
  const file = useRef<HTMLInputElement>(null);
  return (
    <Section title="Exportar e importar" open>
      <p className="text-sm text-slate-600" aria-live="polite">{SYNC_TEXT[sync.status]}{sync.detail ? ` ${sync.detail}` : ''}</p>
      <div className="flex flex-wrap gap-2">
        <Btn onClick={() => exportPDF(plan, state)}>📄 Plan en PDF</Btn>
        <Btn onClick={() => exportPDF(plan, state, true)}>📄 PDF con bloques fijos</Btn>
        <Btn onClick={() => exportICS(plan, state)}>📅 Calendario (.ics)</Btn>
        <Btn onClick={() => exportJSON(state)}>💾 Copia de seguridad (JSON)</Btn>
        <Btn onClick={() => file.current?.click()}>📂 Importar copia</Btn>
        <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          try {
            const s = await importJSON(f);
            if (await ask('Esto sustituye todos los datos actuales por los de la copia. ¿Seguir?', 'Sí, importar')) { replace(s); toast('Copia importada'); }
          } catch (err) { await notify((err as Error).message); }
          e.target.value = '';
        }} />
      </div>
      <Btn variant="danger" onClick={async () => {
        if (await ask('Se borrarán tus marcas, balances y cambios y se volverá a los datos de partida. ¿Seguir? (Haz antes una copia si la quieres.)', 'Sí, volver al principio')) {
          replace(seedState()); toast('Datos de partida restaurados');
        }
      }}>Volver a los datos de partida</Btn>
    </Section>
  );
}

// ---------- Asignaturas ----------
function Asignaturas() {
  const { state, update } = useStore();
  const set = (id: string, patch: Partial<Subject>) =>
    update((s) => ({ ...s, subjects: s.subjects.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));
  return (
    <Section title="Asignaturas y exámenes">
      {state.subjects.map((sub) => (
        <div key={sub.id} className="grid gap-2 rounded-xl border border-slate-200 p-3 sm:grid-cols-2">
          <Field label="Nombre"><input className={input} value={sub.name} onChange={(e) => set(sub.id, { name: e.target.value })} /></Field>
          <Field label="Nombre corto"><input className={input} value={sub.short} onChange={(e) => set(sub.id, { short: e.target.value })} /></Field>
          <Field label="Profesor"><input className={input} value={sub.professor} onChange={(e) => set(sub.id, { professor: e.target.value })} /></Field>
          <Field label="Sitio por defecto">
            <select className={input} value={sub.place} onChange={(e) => set(sub.id, { place: e.target.value as SubjectPlace })}>
              {(['casa', 'fuera', 'cualquiera'] as SubjectPlace[]).map((p) => <option key={p} value={p}>{PLACE_LABEL[p]}</option>)}
            </select>
          </Field>
          <Field label="Fecha del examen"><input type="date" className={input} value={sub.examDate} onChange={(e) => set(sub.id, { examDate: e.target.value })} /></Field>
          <Field label="Hora del examen"><input type="time" className={input} value={sub.examTime} onChange={(e) => set(sub.id, { examTime: e.target.value })} /></Field>
          <Field label="Material"><input className={input} value={sub.material} onChange={(e) => set(sub.id, { material: e.target.value })} /></Field>
          <Field label="Color"><input type="color" className="h-10 w-20" value={sub.color} onChange={(e) => set(sub.id, { color: e.target.value })} /></Field>
          <div className="sm:col-span-2">
            <Btn variant="danger" onClick={async () => {
              if (await ask(`¿Borrar ${sub.name} y todas sus unidades?`, 'Sí, borrar')) update((s) => ({ ...s, subjects: s.subjects.filter((x) => x.id !== sub.id), units: s.units.filter((u) => u.subjectId !== sub.id) }));
            }}>Borrar asignatura</Btn>
          </div>
        </div>
      ))}
      <Btn onClick={() => update((s) => ({
        ...s, subjects: [...s.subjects, { id: uid('ASIG'), name: 'Nueva asignatura', short: 'Nueva', color: '#6a4ce2', professor: '', examDate: s.subjects.at(-1)?.examDate ?? '2027-01-31', examTime: '09:00', place: 'cualquiera', material: '' }],
      }))}>+ Añadir asignatura</Btn>
    </Section>
  );
}

// ---------- Unidades ----------
function Unidades() {
  const { state, update } = useStore();
  const [sid, setSid] = useState(state.subjects[0]?.id ?? '');
  const units = state.units.filter((u) => u.subjectId === sid).sort((a, b) => a.order - b.order);
  const set = (id: string, patch: Partial<Unit>) => update((s) => ({ ...s, units: s.units.map((u) => (u.id === id ? { ...u, ...patch } : u)) }));
  const move = (u: Unit, dir: -1 | 1) => {
    const i = units.indexOf(u);
    const other = units[i + dir];
    if (!other) return;
    update((s) => ({ ...s, units: s.units.map((x) => (x.id === u.id ? { ...x, order: other.order } : x.id === other.id ? { ...x, order: u.order } : x)) }));
  };
  return (
    <Section title="Unidades de estudio">
      <select className={input} value={sid} onChange={(e) => setSid(e.target.value)}>
        {state.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        <option value="">Tareas sueltas (sin examen)</option>
      </select>
      <div className="space-y-2">
        {units.map((u, k) => (
          <div key={u.id} className="rounded-xl border border-slate-200 p-3">
            <div className="flex items-start gap-2">
              <input className={`${input} flex-1`} value={u.title} onChange={(e) => set(u.id, { title: e.target.value })} />
              <Btn variant="ghost" disabled={k === 0} onClick={() => move(u, -1)} aria-label="Subir">↑</Btn>
              <Btn variant="ghost" disabled={k === units.length - 1} onClick={() => move(u, 1)} aria-label="Bajar">↓</Btn>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Field label="Minutos"><input type="number" className={input} value={u.minutes} onChange={(e) => set(u.id, { minutes: Math.max(1, Number(e.target.value) || 0) })} /></Field>
              <Field label="Ya hechos (min)"><input type="number" className={input} value={u.doneMinutes} onChange={(e) => set(u.id, { doneMinutes: Math.max(0, Number(e.target.value) || 0) })} /></Field>
              <Field label="Fase">
                <select className={input} value={u.phase} onChange={(e) => set(u.id, { phase: e.target.value as Phase })}>
                  {Object.entries(PHASE_LABEL).map(([k2, v]) => <option key={k2} value={k2}>{v}</option>)}
                </select>
              </Field>
              <Field label="Sitio">
                <select className={input} value={u.place ?? ''} onChange={(e) => set(u.id, { place: (e.target.value || undefined) as Place | undefined })}>
                  <option value="">El de la asignatura</option>
                  <option value="casa">Solo casa</option>
                  <option value="fuera">Solo fuera</option>
                </select>
              </Field>
              <Field label="Después de (ids, separados por comas)">
                <input className={input} value={u.dependsOn.join(', ')} onChange={(e) => set(u.id, { dependsOn: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })} />
              </Field>
              <Field label="Orden de recorte (0 = no)"><input type="number" className={input} value={u.cutRank} onChange={(e) => set(u.id, { cutRank: Math.max(0, Number(e.target.value) || 0) })} /></Field>
              <label className="flex items-center gap-2"><input type="checkbox" className="h-5 w-5" checked={u.optional} onChange={(e) => set(u.id, { optional: e.target.checked })} /> Opcional</label>
              <label className="flex items-center gap-2"><input type="checkbox" className="h-5 w-5" checked={u.cut} onChange={(e) => set(u.id, { cut: e.target.checked })} /> Recortada</label>
            </div>
            <div className="mt-2 flex items-center justify-between text-xs text-slate-400">
              <span>id: {u.id}</span>
              <button className="text-red-700" onClick={async () => { if (await ask(`¿Borrar «${u.title}»?`, 'Sí, borrar')) update((s) => ({ ...s, units: s.units.filter((x) => x.id !== u.id), pins: s.pins.filter((p) => p.unitId !== u.id) })); }}>Borrar</button>
            </div>
          </div>
        ))}
      </div>
      <Btn onClick={() => update((s) => ({
        ...s, units: [...s.units, {
          id: uid('u'), subjectId: sid, title: 'Nueva unidad', minutes: 60, phase: sid ? 'primera' : 'tarea',
          order: Math.max(0, ...s.units.map((u) => u.order)) + 1, dependsOn: [], optional: false, cutRank: 0, cut: false, doneMinutes: 0,
        }],
      }))}>+ Añadir unidad</Btn>
      {!sid && <p className="text-sm text-slate-500">Las tareas sueltas solo se planifican si las fijas con candado (sección «Tareas fijadas»).</p>}
    </Section>
  );
}

// ---------- Semana tipo ----------
function Semana() {
  const { state, update } = useStore();
  const [set, setSet] = useState<WeekSet>('clase');
  const patch = (id: string, p: Partial<ScheduleBlock>) => update((s) => ({ ...s, schedule: s.schedule.map((b) => (b.id === id ? { ...b, ...p } : b)) }));
  return (
    <Section title="Semana tipo (bloques fijos y huecos de estudio)">
      <div className="flex gap-2">
        <Btn variant={set === 'clase' ? 'primary' : 'normal'} onClick={() => setSet('clase')}>Semana con clase</Btn>
        <Btn variant={set === 'vacaciones' ? 'primary' : 'normal'} onClick={() => setSet('vacaciones')}>Vacaciones</Btn>
      </div>
      {WEEKDAYS.map((name, wd) => {
        const blocks = state.schedule.filter((b) => b.weekday === wd && b.sets.includes(set)).sort((a, b) => toMin(a.start) - toMin(b.start));
        return (
          <div key={wd} className="rounded-xl border border-slate-200 p-3">
            <div className="mb-2 font-semibold">{name}</div>
            <div className="space-y-2">
              {blocks.map((b) => (
                <div key={b.id} className={`flex flex-wrap items-center gap-2 rounded-lg p-2 ${b.kind === 'fijo' ? 'bg-slate-100' : 'bg-sky-50'}`}>
                  <input type="time" className={input} value={b.start} onChange={(e) => patch(b.id, { start: e.target.value })} />
                  <input type="time" className={input} value={b.end === '24:00' ? '23:59' : b.end} onChange={(e) => patch(b.id, { end: e.target.value })} />
                  <select className={input} value={b.kind} onChange={(e) => patch(b.id, { kind: e.target.value as 'fijo' | 'estudio', place: e.target.value === 'estudio' ? b.place ?? 'casa' : undefined })}>
                    <option value="fijo">Fijo</option><option value="estudio">Estudio</option>
                  </select>
                  {b.kind === 'fijo'
                    ? <input className={`${input} min-w-40 flex-1`} value={b.label} onChange={(e) => patch(b.id, { label: e.target.value })} />
                    : <select className={input} value={b.place} onChange={(e) => patch(b.id, { place: e.target.value as Place })}>
                        <option value="casa">Casa</option><option value="fuera">Fuera</option>
                      </select>}
                  <input className={`${input} min-w-32 flex-1`} placeholder="Sitio concreto" value={b.placeName ?? ''} onChange={(e) => patch(b.id, { placeName: e.target.value || undefined })} />
                  <label className="flex items-center gap-1 text-sm">desde <input type="date" className={input} value={b.from ?? ''} onChange={(e) => patch(b.id, { from: e.target.value || undefined })} /></label>
                  <label className="flex items-center gap-1 text-sm">hasta <input type="date" className={input} value={b.until ?? ''} onChange={(e) => patch(b.id, { until: e.target.value || undefined })} /></label>
                  <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={b.sets.length === 2} onChange={(e) => patch(b.id, { sets: e.target.checked ? ['clase', 'vacaciones'] : [set] })} /> en las dos semanas</label>
                  <button className="text-sm text-red-700" onClick={() => update((s) => ({ ...s, schedule: s.schedule.filter((x) => x.id !== b.id) }))}>Borrar</button>
                </div>
              ))}
            </div>
            <div className="mt-2 flex gap-2">
              <Btn onClick={() => update((s) => ({ ...s, schedule: [...s.schedule, { id: uid('b'), weekday: wd, start: '10:00', end: '11:00', kind: 'estudio', label: 'Estudio', sets: [set], place: 'casa' }] }))}>+ Hueco de estudio</Btn>
              <Btn onClick={() => update((s) => ({ ...s, schedule: [...s.schedule, { id: uid('b'), weekday: wd, start: '10:00', end: '11:00', kind: 'fijo', label: 'Bloque fijo', sets: ['clase', 'vacaciones'] }] }))}>+ Bloque fijo</Btn>
            </div>
          </div>
        );
      })}
      <p className="text-sm text-slate-500">«Desde / hasta» sirven para activar un bloque solo entre dos fechas (p. ej., clases particulares o prácticas que no haya en vacaciones).</p>
    </Section>
  );
}

// ---------- Días especiales ----------
function Especiales() {
  const { state, update } = useStore();
  const setExc = (date: string, p: Partial<DayException>) => update((s) => ({ ...s, exceptions: s.exceptions.map((e) => (e.date === date ? { ...e, ...p } : e)) }));
  const setOv = (id: string, p: Partial<PlaceOverride>) => update((s) => ({ ...s, placeOverrides: s.placeOverrides.map((o) => (o.id === id ? { ...o, ...p } : o)) }));
  return (
    <Section title="Días especiales, vacaciones y cambios de sitio">
      <h3 className="font-semibold">Periodos con semana de vacaciones</h3>
      {state.periods.map((p, k) => (
        <div key={k} className="flex flex-wrap items-center gap-2">
          <input type="date" className={input} value={p.from} onChange={(e) => update((s) => ({ ...s, periods: s.periods.map((x, j) => (j === k ? { ...x, from: e.target.value } : x)) }))} />
          a <input type="date" className={input} value={p.to} onChange={(e) => update((s) => ({ ...s, periods: s.periods.map((x, j) => (j === k ? { ...x, to: e.target.value } : x)) }))} />
          <span className="text-sm text-slate-500">{p.label}</span>
          <button className="text-sm text-red-700" onClick={() => update((s) => ({ ...s, periods: s.periods.filter((_, j) => j !== k) }))}>Borrar</button>
        </div>
      ))}
      <Btn onClick={() => update((s) => ({ ...s, periods: [...s.periods, { from: '2027-01-01', to: '2027-01-07', set: 'vacaciones', label: 'Vacaciones' }] }))}>+ Periodo de vacaciones</Btn>

      <h3 className="pt-2 font-semibold">Días libres y «solo mañana»</h3>
      {[...state.exceptions].sort((a, b) => a.date.localeCompare(b.date)).map((e) => (
        <div key={e.date} className="flex flex-wrap items-center gap-2">
          <input type="date" className={input} value={e.date} onChange={(ev) => setExc(e.date, { date: ev.target.value })} />
          <select className={input} value={e.type} onChange={(ev) => setExc(e.date, { type: ev.target.value as 'libre' | 'manana' })}>
            <option value="libre">Libre</option><option value="manana">Solo mañana</option>
          </select>
          <input className={`${input} flex-1`} placeholder="Nota" value={e.note ?? ''} onChange={(ev) => setExc(e.date, { note: ev.target.value })} />
          <button className="text-sm text-red-700" onClick={() => update((s) => ({ ...s, exceptions: s.exceptions.filter((x) => x.date !== e.date) }))}>Borrar</button>
        </div>
      ))}
      <AddException />

      <h3 className="pt-2 font-semibold">Cambios de sitio por fechas</h3>
      {state.placeOverrides.map((o) => (
        <div key={o.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 p-2">
          <input type="date" className={input} value={o.from} onChange={(e) => setOv(o.id, { from: e.target.value })} />
          a <input type="date" className={input} value={o.to} onChange={(e) => setOv(o.id, { to: e.target.value })} />
          <select className={input} value={o.scope} onChange={(e) => setOv(o.id, { scope: e.target.value as PlaceOverride['scope'] })}>
            <option value="todos">todos los huecos</option><option value="manana">huecos de mañana</option><option value="tarde">huecos de tarde</option>
          </select>
          → <select className={input} value={o.place} onChange={(e) => setOv(o.id, { place: e.target.value as Place })}>
            <option value="fuera">Fuera</option><option value="casa">Casa</option>
          </select>
          <input className={`${input} flex-1`} value={o.placeName} onChange={(e) => setOv(o.id, { placeName: e.target.value })} />
          <button className="text-sm text-red-700" onClick={() => update((s) => ({ ...s, placeOverrides: s.placeOverrides.filter((x) => x.id !== o.id) }))}>Borrar</button>
        </div>
      ))}
      <Btn onClick={() => update((s) => ({ ...s, placeOverrides: [...s.placeOverrides, { id: uid('ov'), from: '2027-01-01', to: '2027-01-01', place: 'fuera', placeName: 'Otro sitio', scope: 'todos' }] }))}>+ Cambio de sitio</Btn>
    </Section>
  );
}

function AddException() {
  const { update } = useStore();
  const [date, setDate] = useState('');
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input type="date" className={input} value={date} onChange={(e) => setDate(e.target.value)} />
      <Btn disabled={!date} onClick={() => { update((s) => ({ ...s, exceptions: [...s.exceptions.filter((x) => x.date !== date), { date, type: 'libre', note: '' }] })); setDate(''); }}>+ Día libre</Btn>
      <Btn disabled={!date} onClick={() => { update((s) => ({ ...s, exceptions: [...s.exceptions.filter((x) => x.date !== date), { date, type: 'manana', until: '14:00', note: '' }] })); setDate(''); }}>+ Solo mañana</Btn>
    </div>
  );
}

// ---------- Reglas ----------
function Reglas() {
  const { state, update } = useStore();
  const st = state.settings;
  const setS = (p: Partial<AppState['settings']>) => update((s) => ({ ...s, settings: { ...s.settings, ...p } }));
  const num = (v: string) => Math.max(0, Number(v) || 0);
  return (
    <Section title="Reglas">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Trozo mínimo (min)"><input type="number" className={input} value={st.minChunk} onChange={(e) => setS({ minChunk: Math.max(5, num(e.target.value)) })} /></Field>
        <Field label="Mínimo semanal (h)"><input type="number" className={input} value={st.weeklyMinHours} onChange={(e) => setS({ weeklyMinHours: num(e.target.value) })} /></Field>
        <Field label="Repaso ligero máximo la víspera (min)"><input type="number" className={input} value={st.eveMaxMinutes} onChange={(e) => setS({ eveMaxMinutes: num(e.target.value) })} /></Field>
        <Field label="Tope del día torcido (min)"><input type="number" className={input} value={st.crookedMinutes} onChange={(e) => setS({ crookedMinutes: num(e.target.value) })} /></Field>
        <Field label="«Solo mañana»: huecos que empiezan antes de"><input type="time" className={input} value={st.morningUntil} onChange={(e) => setS({ morningUntil: e.target.value })} /></Field>
        <label className="flex items-center gap-2 sm:col-span-2"><input type="checkbox" className="h-5 w-5" checked={st.eveExclusive} onChange={(e) => setS({ eveExclusive: e.target.checked })} />
          La víspera de un examen no se estudia nada más (si lo quitas, lo que sobre tras el repaso se usa para otras asignaturas)</label>
      </div>
      <div>
        <div className="mb-1 font-medium">Prioridad en casa (cuando la urgencia es parecida)</div>
        <ol className="space-y-1">
          {st.homeOrder.map((sid, k) => (
            <li key={sid} className="flex items-center gap-2">
              <span>{k + 1}. {state.subjects.find((s) => s.id === sid)?.name ?? sid}</span>
              <Btn variant="ghost" disabled={k === 0} onClick={() => { const o = [...st.homeOrder]; [o[k - 1], o[k]] = [o[k], o[k - 1]]; setS({ homeOrder: o }); }}>↑</Btn>
              <button className="text-sm text-red-700" onClick={() => setS({ homeOrder: st.homeOrder.filter((x) => x !== sid) })}>Quitar</button>
            </li>
          ))}
        </ol>
        <select className={`${input} mt-2`} value="" onChange={(e) => e.target.value && setS({ homeOrder: [...st.homeOrder, e.target.value] })}>
          <option value="">+ Añadir asignatura a la lista…</option>
          {state.subjects.filter((s) => !st.homeOrder.includes(s.id)).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </div>
      <div>
        <div className="mb-1 font-medium">Tareas recurrentes</div>
        {state.recurring.map((r) => (
          <div key={r.id} className="flex flex-wrap items-center gap-2">
            <input className={input} value={r.title} onChange={(e) => update((s) => ({ ...s, recurring: s.recurring.map((x) => (x.id === r.id ? { ...x, title: e.target.value } : x)) }))} />
            <input type="number" className={`${input} w-20`} value={r.minutes} onChange={(e) => update((s) => ({ ...s, recurring: s.recurring.map((x) => (x.id === r.id ? { ...x, minutes: num(e.target.value) } : x)) }))} /> min
            hasta <input type="date" className={input} value={r.until} onChange={(e) => update((s) => ({ ...s, recurring: s.recurring.map((x) => (x.id === r.id ? { ...x, until: e.target.value } : x)) }))} />
            <button className="text-sm text-red-700" onClick={() => update((s) => ({ ...s, recurring: s.recurring.filter((x) => x.id !== r.id) }))}>Borrar</button>
          </div>
        ))}
        <Btn className="mt-2" onClick={() => update((s) => ({ ...s, recurring: [...s.recurring, { id: uid('rec'), title: 'Nueva tarea diaria', minutes: 20, from: '2026-01-01', until: '2027-01-18', except: [] }] }))}>+ Tarea recurrente</Btn>
      </div>
    </Section>
  );
}

// ---------- Fijados ----------
function Fijados() {
  const { state, update } = useStore();
  const [unitId, setUnitId] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('10:00');
  const [minutes, setMinutes] = useState('60');
  const title = (id: string) => state.units.find((u) => u.id === id)?.title ?? id;
  return (
    <Section title="Tareas fijadas con candado">
      <ul className="space-y-1">
        {[...state.pins].sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start).map((p) => (
          <li key={p.id} className="flex flex-wrap items-center justify-between gap-2">
            <span>🔒 {p.date} {toHHMM(p.start)} · {p.minutes} min · {title(p.unitId)}</span>
            <button className="text-sm text-red-700" onClick={() => update((s) => ({ ...s, pins: s.pins.filter((x) => x.id !== p.id) }))}>Quitar candado</button>
          </li>
        ))}
        {!state.pins.length && <li className="text-slate-500">No hay nada fijado.</li>}
      </ul>
      <div className="grid gap-2 sm:grid-cols-4">
        <select className={`${input} sm:col-span-4`} value={unitId} onChange={(e) => setUnitId(e.target.value)}>
          <option value="">Elige una unidad o tarea…</option>
          {state.units.filter((u) => !u.cut).map((u) => <option key={u.id} value={u.id}>{u.subjectId ? `${state.subjects.find((s) => s.id === u.subjectId)?.short}: ` : ''}{u.title}</option>)}
        </select>
        <input type="date" className={input} value={date} onChange={(e) => setDate(e.target.value)} />
        <input type="time" className={input} value={time} onChange={(e) => setTime(e.target.value)} />
        <input type="number" className={input} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
        <Btn disabled={!unitId || !date} onClick={() => {
          update((s) => ({ ...s, pins: [...s.pins, { id: uid('pin'), unitId, date, start: toMin(time), minutes: Math.max(5, Number(minutes) || 60) }] }));
          setUnitId(''); setDate('');
        }}>Fijar</Btn>
      </div>
    </Section>
  );
}
