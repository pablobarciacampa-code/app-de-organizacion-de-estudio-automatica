// Algoritmo de planificación: funciones puras que reciben el estado y devuelven el plan.
import { addDays, dateRange, diffDays, toHHMM, toMin, weekday, type ISODate } from './dates';
import type {
  AppState, CutSuggestion, DayMode, Place, Plan, PlanDay, PlanItem, StudySlot, Subject, SubjectStat, Unit, WeekSet,
  Pin,
} from './types';

export const EXAM_DURATION = 120;
/** No se estudia en los 30 min previos al examen */
export const EXAM_MARGIN = 30;
const DAY = 1440;

interface Interval extends StudySlot { cursor: number }

interface Frame {
  idx: number;
  date: ISODate;
  mode: DayMode;
  set: WeekSet;
  exams: Subject[];
  eveOf?: Subject;
  slots: StudySlot[];
  free: Interval[];
  items: PlanItem[];
}

// ---------- utilidades ----------

export function unitRemaining(u: Unit): number {
  return u.cut ? 0 : Math.max(0, u.minutes - u.doneMinutes);
}

/** Tamaño de trozo que cabe en `cap` sin dejar trozos de menos de `minChunk` (0 si no cabe). */
export function chunkFor(rem: number, cap: number, minChunk: number): number {
  if (rem <= 0 || cap <= 0) return 0;
  if (rem <= cap) return rem; // termina la unidad (un resto pequeño de antes se permite)
  if (cap < minChunk) return 0;
  let c = cap;
  if (rem - c < minChunk) c = rem - minChunk;
  return c >= minChunk ? c : 0;
}

/** Resta [a, b) a una lista de intervalos */
function subtract<T extends { start: number; end: number }>(list: T[], a: number, b: number): T[] {
  const out: T[] = [];
  for (const s of list) {
    if (b <= s.start || a >= s.end) { out.push(s); continue; }
    if (a > s.start) out.push({ ...s, end: a });
    if (b < s.end) out.push({ ...s, start: b });
  }
  return out;
}

export function weekSetFor(state: AppState, date: ISODate): WeekSet {
  return state.periods.find((p) => date >= p.from && date <= p.to)?.set ?? 'clase';
}

/** Primer día que se planifica: hoy, o mañana si hoy ya tiene el Balance cerrado. */
export function planStart(state: AppState, today: ISODate): ISODate {
  return state.logs[today]?.closed ? addDays(today, 1) : today;
}

function examStart(s: Subject): number {
  return toMin(s.examTime || '09:00');
}

function placesOf(state: AppState, u: Unit): Place[] {
  if (u.place) return [u.place];
  const s = state.subjects.find((x) => x.id === u.subjectId);
  return !s || s.place === 'cualquiera' ? ['casa', 'fuera'] : [s.place];
}

function subjectPlaces(s: Subject): Place[] {
  return s.place === 'cualquiera' ? ['casa', 'fuera'] : [s.place];
}

// ---------- días ----------

function buildFrames(state: AppState, from: ISODate, to: ISODate): Frame[] {
  return dateRange(from, to).map((date, idx) => {
    const wd = weekday(date);
    const set = weekSetFor(state, date);
    const active = state.schedule.filter((b) =>
      b.weekday === wd && b.sets.includes(set) && (!b.from || date >= b.from) && (!b.until || date <= b.until));
    const exc = state.exceptions.find((e) => e.date === date);
    const exams = state.subjects.filter((s) => s.examDate === date).sort((a, b) => examStart(a) - examStart(b));
    const eveOf = state.subjects.filter((s) => s.examDate === addDays(date, 1)).sort((a, b) => examStart(a) - examStart(b))[0];
    const log = state.logs[date];

    const items: PlanItem[] = active.filter((b) => b.kind === 'fijo').map((b) => ({
      key: `${date}-fijo-${b.id}`, date, start: toMin(b.start), end: toMin(b.end), kind: 'fijo' as const, title: b.label,
      placeName: b.placeName,
    }));

    let slots: StudySlot[] = active.filter((b) => b.kind === 'estudio')
      .map((b) => ({ start: toMin(b.start), end: toMin(b.end), place: b.place ?? 'casa', placeName: b.placeName }))
      .sort((a, b) => a.start - b.start);

    // Cambios de sitio por fechas (casa de mi hermano…)
    for (const o of state.placeOverrides ?? []) {
      if (date < o.from || date > o.to) continue;
      slots = slots.map((s) => {
        const morning = s.start < toMin('14:00');
        const applies = o.scope === 'todos' || (o.scope === 'manana' ? morning : !morning);
        return applies ? { ...s, place: o.place, placeName: o.placeName } : s;
      });
    }

    let mode: DayMode = 'normal';
    if (exc?.type === 'manana') {
      const until = toMin(exc.until || state.settings.morningUntil || '14:00');
      slots = slots.filter((s) => s.start < until);
      mode = 'manana';
    }
    // Los bloques fijos nunca se solapan con el estudio
    for (const f of items) slots = subtract(slots, f.start, f.end);
    if (exams.length) {
      slots = slots.map((s) => ({ ...s, end: Math.min(s.end, examStart(exams[0]) - EXAM_MARGIN) })).filter((s) => s.end > s.start);
      mode = 'examen';
    }
    if (eveOf) mode = 'vispera';
    if (log?.crooked && !log.closed) mode = 'torcido';
    if (exc?.type === 'libre') { mode = 'libre'; slots = []; }

    for (const s of exams) {
      const st = examStart(s);
      items.push({ key: `${date}-examen-${s.id}`, date, start: st, end: st + EXAM_DURATION, kind: 'examen', title: `EXAMEN · ${s.name}`, subjectId: s.id });
    }
    slots = slots.filter((s) => s.end - s.start > 0);
    return { idx, date, mode, set, exams, eveOf, slots, free: slots.map((s) => ({ ...s, cursor: s.start })), items };
  });
}

// ---------- planificador ----------

function planCore(state: AppState, today: ISODate): Plan {
  const from = planStart(state, today);
  const active = state.subjects.filter((s) => s.examDate >= from);
  if (!active.length) return { from, to: from, days: [], stats: [], cutSuggestions: [] };
  const to = active.map((s) => s.examDate).sort().at(-1)!;
  const { minChunk, eveMaxMinutes, crookedMinutes } = state.settings;
  const frames = buildFrames(state, from, to);
  const subjectById = new Map(state.subjects.map((s) => [s.id, s]));
  const unitById = new Map(state.units.map((u) => [u.id, u]));

  const rem = new Map<string, number>();
  /** Momento (día·1440 + minuto) en que la unidad queda terminada en el plan */
  const finishAt = new Map<string, number>();
  for (const u of state.units) {
    const r = unitRemaining(u);
    rem.set(u.id, r);
    if (r === 0) finishAt.set(u.id, -Infinity);
  }
  const depsOk = (u: Unit, pos: number) =>
    u.dependsOn.every((d) => !unitById.has(d) || (finishAt.has(d) && finishAt.get(d)! <= pos));

  const take = (u: Unit, minutes: number, f: Frame, start: number, place: Place, placeName?: string, pin?: Pin) => {
    const left = (rem.get(u.id) ?? 0) - minutes;
    rem.set(u.id, left);
    if (left === 0) finishAt.set(u.id, f.idx * DAY + start + minutes);
    f.items.push({
      key: pin ? (pin.key ?? `${f.date}-pin-${pin.id}`) : `${f.date}-${start}-${u.id}`, date: f.date, start, end: start + minutes,
      kind: 'unidad', title: u.title, subjectId: u.subjectId || undefined, unitId: u.id, finishesUnit: left === 0,
      place, placeName, pinId: pin && !pin.virtual ? pin.id : undefined, virtual: pin?.virtual || undefined,
    });
  };

  // 1) Trozos fijados con candado: se colocan primero y no se mueven
  const pins = [...state.pins].filter((p) => p.date >= from && p.date <= to)
    .sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start);
  for (const p of pins) {
    const u = unitById.get(p.unitId);
    const f = frames[diffDays(p.date, from)];
    if (!u || !f || u.cut) continue;
    const m = Math.min(p.minutes, rem.get(u.id) ?? 0);
    if (m <= 0) continue;
    const slot = f.slots.find((s) => p.start >= s.start && p.start < s.end);
    const place = slot?.place ?? placesOf(state, u)[0];
    take(u, m, f, p.start, place, slot?.placeName, p);
    f.free = subtract(f.free, p.start, p.start + m).map((s) => ({ ...s, cursor: s.start }));
  }

  // 2) Tareas recurrentes (Anki): al final del último hueco del día
  for (const f of frames) {
    if (f.mode === 'libre') continue;
    for (const r of state.recurring) {
      if (f.date < r.from || f.date > r.until || r.except.includes(f.date)) continue;
      const iv = [...f.free].reverse().find((s) => s.end - s.cursor >= r.minutes);
      if (!iv) continue;
      iv.end -= r.minutes;
      f.items.push({
        key: `${f.date}-rec-${r.id}`, date: f.date, start: iv.end, end: iv.end + r.minutes, kind: 'recurrente', title: r.title,
        place: iv.place, placeName: iv.placeName,
      });
    }
  }

  // Capacidad útil futura por asignatura (en sus sitios, días normales hasta la antevíspera)
  const studyMode = (m: DayMode) => m === 'normal' || m === 'manana' || m === 'examen';
  const dayCap = (f: Frame, places: Place[]) =>
    f.free.filter((s) => places.includes(s.place)).reduce((a, s) => a + s.end - s.cursor, 0);
  const futureCap = new Map<string, number[]>();
  for (const s of active) {
    const places = subjectPlaces(s);
    const lastStudy = addDays(s.examDate, -2);
    const arr = new Array(frames.length + 1).fill(0);
    for (let i = frames.length - 1; i >= 0; i--) {
      const f = frames[i];
      arr[i] = arr[i + 1] + ((studyMode(f.mode) || (f.mode === 'vispera' && !state.settings.eveExclusive)) && f.date <= lastStudy ? dayCap(f, places) : 0);
    }
    futureCap.set(s.id, arr);
  }
  const pendingOf = (sid: string) => state.units
    .filter((u) => u.subjectId === sid && !u.optional).reduce((a, u) => a + (rem.get(u.id) ?? 0), 0);

  const candidates = (sid: string, place: Place, pos: number, opts: { optional?: boolean; phase?: Unit['phase'] } = {}) =>
    state.units
      .filter((u) => u.subjectId === sid && (rem.get(u.id) ?? 0) > 0 && u.optional === !!opts.optional &&
        (!opts.phase || u.phase === opts.phase) && placesOf(state, u).includes(place) && depsOk(u, pos))
      .sort((a, b) => a.order - b.order);

  /** Intenta colocar una unidad de la asignatura en el hueco; devuelve los minutos colocados. */
  const tryPlace = (f: Frame, iv: Interval, sid: string, budget = Infinity,
    opts: { optional?: boolean; phase?: Unit['phase']; anyPlace?: boolean } = {}): number => {
    const cap = Math.min(iv.end - iv.cursor, budget);
    const pos = f.idx * DAY + iv.cursor;
    const places: Place[] = opts.anyPlace ? ['casa', 'fuera'] : [iv.place];
    for (const p of places) {
      for (const u of candidates(sid, p, pos, opts)) {
        const c = chunkFor(rem.get(u.id)!, cap, minChunk);
        if (c > 0) { take(u, c, f, iv.cursor, iv.place, iv.placeName); iv.cursor += c; return c; }
      }
    }
    return 0;
  };

  /** Rellena con una sola asignatura hasta un tope (víspera, día torcido). */
  const fillSubject = (f: Frame, sid: string, budget: number, opts: { phase?: Unit['phase']; anyPlace?: boolean; oneUnit?: boolean } = {}) => {
    let used = 0;
    for (const iv of f.free) {
      while (used < budget) {
        const before = f.items.length;
        const c = tryPlace(f, iv, sid, budget - used, opts);
        if (!c) break;
        used += c;
        const placed = f.items[before];
        if (opts.oneUnit && placed.finishesUnit) return used;
      }
      if (used >= budget) break;
    }
    return used;
  };

  for (const f of frames) {
    if (f.mode === 'libre') continue;
    if (f.mode === 'torcido') {
      // Solo la unidad siguiente de la asignatura del examen más cercano (y el Anki)
      const nearest = active.filter((s) => s.examDate > f.date).sort((a, b) => a.examDate.localeCompare(b.examDate))[0];
      if (nearest) {
        const used = fillSubject(f, nearest.id, crookedMinutes, { oneUnit: true });
        if (!used) fillSubject(f, nearest.id, crookedMinutes, { oneUnit: true, anyPlace: true });
      }
      continue;
    }
    if (f.mode === 'vispera' && f.eveOf) {
      // Solo repaso ligero (fase «repaso») de esa asignatura, como mucho eveMaxMinutes
      const s = f.eveOf;
      let left = eveMaxMinutes - fillSubject(f, s.id, eveMaxMinutes, { phase: 'repaso' });
      if (!state.settings.eveExclusive) { fillNormal(f); continue; }
      for (const iv of f.free) {
        const c = Math.min(iv.end - iv.cursor, left);
        if (left < minChunk) break;
        if (c >= minChunk) {
          f.items.push({ key: `${f.date}-ligero-${iv.cursor}`, date: f.date, start: iv.cursor, end: iv.cursor + c, kind: 'repaso-ligero', title: `Repaso ligero · ${s.name}`, subjectId: s.id, place: iv.place, placeName: iv.placeName });
          iv.cursor += c;
          left -= c;
        }
      }
      continue;
    }
    fillNormal(f);
  }

  // 3) Opcionales: solo en el hueco que sobra después de todo lo demás
  for (const f of frames) {
    if (!studyMode(f.mode)) continue;
    const eligible = active.filter((s) => diffDays(s.examDate, f.date) >= 2).sort((a, b) => a.examDate.localeCompare(b.examDate));
    for (const iv of f.free) {
      let again = true;
      while (again) {
        again = false;
        for (const s of eligible) if (tryPlace(f, iv, s.id, Infinity, { optional: true })) { again = true; break; }
      }
    }
  }

  function fillNormal(f: Frame) {
    const eligible = active.filter((s) => diffDays(s.examDate, f.date) >= 2);
    if (!eligible.length) return;
    const nearest = [...eligible].sort((a, b) => a.examDate.localeCompare(b.examDate))[0];
    const nearPlaces = subjectPlaces(nearest);
    // Último hueco del día donde puede ir la asignatura más cercana: allí se le garantiza un bloque
    let guarantee = -1;
    f.free.forEach((iv, i) => { if (nearPlaces.includes(iv.place) && iv.end - iv.cursor >= minChunk) guarantee = i; });
    const assigned = new Map<string, number>();
    const homeRank = (sid: string) => {
      const i = state.settings.homeOrder.indexOf(sid);
      return i >= 0 ? i : 99;
    };

    f.free.forEach((iv, i) => {
      for (;;) {
        if (iv.end - iv.cursor <= 0) break;
        const todayLeft = (sid: string) => f.free.slice(i)
          .filter((x) => subjectPlaces(subjectById.get(sid)!).includes(x.place))
          .reduce((a, x) => a + x.end - x.cursor, 0);
        const ranked = eligible.map((s) => {
          const avail = todayLeft(s.id) + futureCap.get(s.id)![f.idx + 1];
          const urgency = pendingOf(s.id) / Math.max(avail, 1);
          return {
            s, urgency,
            bucket: Math.floor(urgency * 10),
            home: iv.place === 'casa' ? homeRank(s.id) : 0,
          };
        }).sort((a, b) => b.bucket - a.bucket || a.home - b.home || b.urgency - a.urgency ||
          a.s.examDate.localeCompare(b.s.examDate));
        // Reserva al final del hueco garantizado para la asignatura del examen más cercano
        const mustReserve = i === guarantee && !assigned.get(nearest.id);
        const reserve = mustReserve ? Math.min(60, iv.end - iv.start) : 0;
        let placed = 0;
        for (const r of ranked) {
          const isNearest = r.s.id === nearest.id;
          const budget = isNearest || !mustReserve ? Infinity : iv.end - iv.cursor - reserve;
          if (budget <= 0) continue;
          placed = tryPlace(f, iv, r.s.id, budget);
          if (placed) { assigned.set(r.s.id, (assigned.get(r.s.id) ?? 0) + placed); break; }
        }
        if (!placed) break;
      }
    });
  }

  // 4) Partes: «(1.ª parte)», «(2.ª parte)»…
  const doneParts = new Map<string, number>();
  for (const log of Object.values(state.logs)) {
    if (!log.closed) continue;
    for (const it of log.items) if (it.unitId && it.doneMinutes > 0 && it.doneMinutes < (unitById.get(it.unitId)?.minutes ?? 0)) {
      doneParts.set(it.unitId, (doneParts.get(it.unitId) ?? 0) + 1);
    }
  }
  const allItems = frames.flatMap((f) => f.items.filter((i) => i.kind === 'unidad'))
    .sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start);
  const byUnit = new Map<string, PlanItem[]>();
  for (const it of allItems) {
    if (!byUnit.has(it.unitId!)) byUnit.set(it.unitId!, []);
    byUnit.get(it.unitId!)!.push(it);
  }
  for (const [uid, list] of byUnit) {
    const offset = doneParts.get(uid) ?? 0;
    if (list.length + offset > 1) list.forEach((it, k) => { it.part = offset + k + 1; it.title = `${it.title} (${offset + k + 1}.ª parte)`; });
  }

  // 5) Resumen por asignatura y propuestas de recorte
  const stats: SubjectStat[] = active.map((s) => {
    const units = state.units.filter((u) => u.subjectId === s.id);
    return {
      subjectId: s.id,
      pendingMinutes: units.filter((u) => !u.optional).reduce((a, u) => a + unitRemaining(u), 0),
      availableMinutes: futureCap.get(s.id)![0] + pinnedMinutes(s.id),
      missingMinutes: units.filter((u) => !u.optional).reduce((a, u) => a + (rem.get(u.id) ?? 0), 0),
      missingOptionalMinutes: units.filter((u) => u.optional).reduce((a, u) => a + (rem.get(u.id) ?? 0), 0),
    };
  });
  function pinnedMinutes(sid: string) {
    return allItems.filter((i) => i.pinId && i.subjectId === sid).reduce((a, i) => a + i.end - i.start, 0);
  }

  const cutSuggestions: CutSuggestion[] = [];
  const totalMissing = stats.reduce((a, s) => a + s.missingMinutes, 0);
  if (totalMissing > 0) {
    const cands = state.units
      .filter((u) => !u.cut && unitRemaining(u) > 0 && (u.optional || u.cutRank > 0) && subjectById.get(u.subjectId)?.examDate! >= from)
      .sort((a, b) => Number(b.optional) - Number(a.optional) || a.cutRank - b.cutRank || b.order - a.order);
    let freed = 0;
    for (const u of cands) {
      if (freed >= totalMissing) break;
      cutSuggestions.push({ unitId: u.id, minutes: unitRemaining(u), reason: u.optional ? 'Opcional' : '2.ª pasada' });
      freed += unitRemaining(u);
    }
  }

  const days: PlanDay[] = frames.map((f) => ({
    date: f.date, mode: f.mode, set: f.set, exams: f.exams.map((s) => s.id), eveOf: f.eveOf?.id, slots: f.slots,
    items: f.items.sort((a, b) => a.start - b.start || a.end - b.end),
    freeMinutes: f.free.reduce((a, s) => a + s.end - s.cursor, 0),
  }));
  return { from, to, days, stats, cutSuggestions };
}

// ---------- utilidades para las vistas ----------

export const isStudy = (i: PlanItem) => i.kind === 'unidad' || i.kind === 'recurrente' || i.kind === 'repaso-ligero';

export function planMinutes(day: PlanDay): number {
  return day.items.filter(isStudy).reduce((a, i) => a + i.end - i.start, 0);
}

export function subjectProgress(state: AppState, sid: string) {
  const units = state.units.filter((u) => u.subjectId === sid && !u.cut);
  const total = units.reduce((a, u) => a + u.minutes, 0);
  const done = units.reduce((a, u) => a + Math.min(u.minutes, u.doneMinutes), 0);
  return { total, done, pct: total ? Math.round((done / total) * 100) : 0 };
}

/** Día previsto en que termina cada unidad */
export function unitFinishDates(plan: Plan): Map<string, ISODate> {
  const m = new Map<string, ISODate>();
  for (const d of plan.days) for (const i of d.items) if (i.unitId && i.finishesUnit) m.set(i.unitId, d.date);
  return m;
}

// ---------- replanificar en el momento con lo marcado hoy ----------

const VIRTUAL = 'v-';

/** Lee la hora y la unidad de la clave de un bloque de estudio («AAAA-MM-DD-minuto-unidad»). */
export function parseItemKey(date: ISODate, key: string): { start: number; unitId: string } | null {
  if (!key.startsWith(date + '-')) return null;
  const m = /^(\d+)-(.+)$/.exec(key.slice(date.length + 1));
  return m ? { start: Number(m[1]), unitId: m[2] } : null;
}

/**
 * Plan de estudio. Si hoy no está cerrado, tiene en cuenta en el momento lo marcado hoy:
 * - Hecha / A medias: lo hecho queda fijo donde estaba y solo se vuelve a colocar lo que falta.
 * - No hecha: la unidad vuelve a la lista y se coloca de nuevo, nunca en ese mismo hueco.
 * - Tras «No hecha», «A medias» o «Replanificar», nada se coloca antes de esa hora (state.replanAt).
 */
export function generatePlan(state: AppState, today: ISODate): Plan {
  const base = planCore(state, today);
  if (base.from !== today) return base;
  const checks = state.checks?.[today] ?? {};
  const cutoff = state.replanAt?.[today];
  const keys = Object.keys(checks);
  if (!keys.length && cutoff == null) return base;

  const baseItems = new Map((base.days[0]?.items ?? []).map((i) => [i.key, i]));
  const units = new Map(state.units.map((u) => [u.id, u]));
  const pins: Pin[] = [];
  const blocks: AppState['schedule'] = [];
  const wd = weekday(today);
  const block = (id: string, start: number, end: number) => {
    if (end > start) blocks.push({ id: VIRTUAL + id, weekday: wd, start: toHHMM(start), end: toHHMM(end), kind: 'fijo', label: '', sets: ['clase', 'vacaciones'], from: today, until: today });
  };
  for (const key of keys) {
    const c = checks[key];
    const k = parseItemKey(today, key);
    if (!k || !units.has(k.unitId)) continue; // fijos, Anki, exámenes, trozos con candado…
    const bi = baseItems.get(key);
    const full = c.minutes ?? (bi ? bi.end - bi.start : 0);
    if (full <= 0) continue;
    const done = c.status === 'hecha' ? full : c.status === 'medias' ? Math.max(0, full - (c.missing ?? 0)) : 0;
    if (done > 0) pins.push({ id: VIRTUAL + key, key, unitId: k.unitId, date: today, start: k.start, minutes: done, virtual: true });
    if (c.status !== 'hecha') block(key, k.start, k.start + full); // ese hueco ya no sirve para esa tarea
  }
  if (cutoff != null) block('antes', 0, cutoff);
  if (!pins.length && !blocks.length) return base;

  const plan = planCore({ ...state, pins: [...pins, ...state.pins], schedule: [...state.schedule, ...blocks] }, today);
  for (const d of plan.days) {
    if (d.date !== today) continue;
    d.items = d.items.filter((i) => !i.key.startsWith(`${today}-fijo-${VIRTUAL}`));
    for (const i of d.items) {
      const bi = i.virtual ? baseItems.get(i.key) : undefined;
      if (bi) { i.place = bi.place; i.placeName = bi.placeName; } // el sitio donde se hizo
    }
  }
  return plan;
}
