import { describe, expect, it } from 'vitest';
import { chunkFor, generatePlan, unitRemaining } from './planner';
import { closeDay, reopenDay, setCrooked } from './balance';
import { seedState } from './seed';
import { toMin } from './dates';
import type { AppState, Plan, PlanItem, ScheduleBlock } from './types';

const TODAY = '2026-12-18';

const unitItems = (plan: Plan): PlanItem[] => plan.days.flatMap((d) => d.items.filter((i) => i.kind === 'unidad'));
const pos = (i: PlanItem, t: number) => `${i.date}T${String(t).padStart(4, '0')}`;
const firstStart = (plan: Plan, id: string) => {
  const i = unitItems(plan).find((x) => x.unitId === id);
  return i && pos(i, i.start);
};
const finish = (plan: Plan, id: string) => {
  const i = unitItems(plan).find((x) => x.unitId === id && x.finishesUnit);
  return i && pos(i, i.end);
};
const day = (plan: Plan, date: string) => plan.days.find((d) => d.date === date)!;
const minutesOf = (plan: Plan, id: string) =>
  unitItems(plan).filter((i) => i.unitId === id).reduce((a, i) => a + i.end - i.start, 0);

/** Estado con huecos de sobra (casa por la mañana, fuera por la tarde) y sin días especiales */
function roomyState(): AppState {
  const s = seedState();
  const schedule: ScheduleBlock[] = [];
  for (let wd = 0; wd < 7; wd++) {
    schedule.push({ id: `c${wd}`, weekday: wd, start: '09:00', end: '13:00', kind: 'estudio', label: 'Estudio', sets: ['clase', 'vacaciones'], place: 'casa' });
    schedule.push({ id: `f${wd}`, weekday: wd, start: '16:00', end: '20:00', kind: 'estudio', label: 'Estudio', sets: ['clase', 'vacaciones'], place: 'fuera' });
  }
  return { ...s, schedule, exceptions: [], placeOverrides: [], pins: [] };
}

describe('trozos de 20 minutos como mínimo', () => {
  it('chunkFor termina la unidad si cabe', () => expect(chunkFor(60, 90, 20)).toBe(60));
  it('chunkFor no deja restos de menos de 20 min', () => expect(chunkFor(75, 60, 20)).toBe(55));
  it('chunkFor no coloca trozos de menos de 20 min', () => expect(chunkFor(75, 15, 20)).toBe(0));
  it('chunkFor no parte 30 min en dos trozos pequeños', () => expect(chunkFor(30, 25, 20)).toBe(0));

  it('en el plan real ningún trozo baja de 20 min y las partes van numeradas', () => {
    const plan = generatePlan(seedState(), TODAY);
    for (const i of unitItems(plan)) expect(i.end - i.start).toBeGreaterThanOrEqual(20);
    const parts = unitItems(plan).filter((i) => i.part);
    expect(parts.length).toBeGreaterThan(0);
    for (const i of parts) expect(i.title).toMatch(new RegExp(`\\(${i.part}\\.ª parte\\)$`));
  });
});

describe('dependencias', () => {
  const plan = generatePlan(seedState(), TODAY);
  const s = seedState();
  it('ninguna unidad empieza antes de que terminen sus «despuesDe»', () => {
    for (const u of s.units) {
      const st = firstStart(plan, u.id);
      if (!st) continue;
      for (const d of u.dependsOn) {
        const f = finish(plan, d);
        expect(f, `${d} antes de ${u.id}`).toBeDefined();
        expect(st >= f!, `${u.id} empieza antes de acabar ${d}`).toBe(true);
      }
    }
  });
  it('el resumen del Tema 5 de Farma va después de terminar el Tema 6', () => {
    expect(firstStart(plan, 'psf-res5')! >= finish(plan, 'psf-t6')!).toBe(true);
  });
});

describe('sitio', () => {
  it('las unidades con sitio fuera/casa solo van en huecos de ese sitio', () => {
    const s = seedState();
    const plan = generatePlan(s, TODAY);
    for (const i of unitItems(plan)) {
      const u = s.units.find((x) => x.id === i.unitId)!;
      const subj = s.subjects.find((x) => x.id === u.subjectId);
      const required = u.place ?? (subj && subj.place !== 'cualquiera' ? subj.place : undefined);
      if (required && !i.pinId) expect(i.place, `${u.id} el ${i.date}`).toBe(required);
    }
  });
  it('en casa va primero Psicometría y luego Psicopatología cuando la urgencia es parecida', () => {
    const s = roomyState();
    // Misma fecha de examen y casi los mismos minutos pendientes: misma urgencia
    s.subjects = s.subjects.map((x) => (x.id === 'PSICOMETRIA' ? { ...x, examDate: '2027-01-07', examTime: '09:00' } : x));
    s.units = s.units.map((u) => (u.id === 'ppt-esq' || u.id === 'ppt-v3a' ? { ...u, cut: true } : u));
    const plan = generatePlan(s, TODAY);
    const casa = day(plan, TODAY).items.filter((i) => i.kind === 'unidad' && i.place === 'casa');
    expect(casa[0].subjectId).toBe('PSICOMETRIA');
    expect(casa.some((i) => i.subjectId === 'PSICOPATO')).toBe(true);
  });
  it('los cambios de sitio por fechas convierten los huecos de esos días', () => {
    const plan = generatePlan(seedState(), TODAY);
    const d = day(plan, '2026-12-28');
    expect(d.slots.find((x) => x.start === toMin('09:30'))!.placeName).toBe('Casa de mi hermano');
    expect(d.slots.find((x) => x.start === toMin('16:00'))!.place).toBe('casa');
  });
});

describe('prioridad', () => {
  it('la asignatura del examen más cercano tiene al menos un bloque cada día de estudio en que cabe', () => {
    const plan = generatePlan(seedState(), TODAY);
    for (const d of plan.days.filter((x) => x.mode === 'normal' && x.date < '2027-01-06')) {
      const hasCasa = d.slots.some((x) => x.place === 'casa' && x.end - x.start >= 40);
      if (hasCasa) expect(d.items.some((i) => i.subjectId === 'PSICOPATO' && i.kind === 'unidad'), d.date).toBe(true);
    }
  });
  it('las opcionales solo usan hueco sobrante', () => {
    const s = seedState();
    const withOpt = generatePlan(s, TODAY);
    s.units = s.units.map((u) => (u.optional ? { ...u, cut: true } : u));
    const withoutOpt = generatePlan(s, TODAY);
    for (const u of s.units.filter((x) => !x.optional)) expect(minutesOf(withOpt, u.id)).toBe(minutesOf(withoutOpt, u.id));
  });
});

describe('días especiales', () => {
  const plan = generatePlan(seedState(), TODAY);
  it('los días libres no tienen ningún bloque de estudio ni Anki', () => {
    for (const date of ['2026-12-25', '2027-01-01']) {
      expect(day(plan, date).mode).toBe('libre');
      expect(day(plan, date).items.filter((i) => i.kind !== 'fijo')).toHaveLength(0);
    }
  });
  it('los días «solo mañana» solo usan huecos que empiezan antes de las 14:00', () => {
    for (const date of ['2026-12-24', '2026-12-31']) {
      const study = day(plan, date).items.filter((i) => i.kind !== 'fijo');
      expect(study.length).toBeGreaterThan(0);
      for (const i of study) expect(i.start).toBeLessThan(toMin('14:00'));
    }
  });
  it('en vacaciones se usa la semana tipo de vacaciones', () => {
    expect(day(plan, '2026-12-22').set).toBe('clase');
    expect(day(plan, '2026-12-23').set).toBe('vacaciones');
    expect(day(plan, '2026-12-23').slots[0].start).toBe(toMin('09:30'));
  });
  it('los bloques fijos nunca se solapan con el estudio', () => {
    for (const d of plan.days) {
      const fixed = d.items.filter((i) => i.kind === 'fijo');
      for (const i of d.items.filter((x) => x.kind !== 'fijo' && x.kind !== 'examen')) {
        for (const f of fixed) expect(i.end <= f.start || i.start >= f.end, `${d.date} ${i.title} / ${f.title}`).toBe(true);
      }
    }
  });
});

describe('exámenes', () => {
  const s = seedState();
  const plan = generatePlan(s, TODAY);
  it('cada asignatura deja de planificarse el día de su examen', () => {
    for (const i of unitItems(plan)) {
      const subj = s.subjects.find((x) => x.id === i.subjectId);
      if (subj) expect(i.date < subj.examDate).toBe(true);
    }
  });
  it('la víspera solo hay repaso ligero de esa asignatura (fase repaso), 2 h como mucho', () => {
    for (const [date, sid] of [['2027-01-06', 'PSICOPATO'], ['2027-01-11', 'FARMA'], ['2027-01-13', 'PSICOMETRIA']]) {
      const d = day(plan, date);
      expect(d.mode).toBe('vispera');
      const study = d.items.filter((i) => i.kind === 'unidad' || i.kind === 'repaso-ligero');
      expect(study.reduce((a, i) => a + i.end - i.start, 0)).toBeLessThanOrEqual(120);
      for (const i of study) {
        expect(i.subjectId).toBe(sid);
        if (i.kind === 'unidad') expect(s.units.find((u) => u.id === i.unitId)!.phase).toBe('repaso');
      }
    }
  });
  it('la tarde del día del examen queda libre', () => {
    const d = day(plan, '2027-01-14');
    const exam = d.items.find((i) => i.kind === 'examen')!;
    expect(exam.start).toBe(toMin('15:00'));
    for (const i of d.items.filter((x) => x.kind !== 'fijo' && x.kind !== 'examen')) expect(i.end).toBeLessThanOrEqual(exam.start);
  });
});

describe('Anki', () => {
  const plan = generatePlan(seedState(), TODAY);
  it('20 min al final del último hueco de cada día de estudio hasta el 6 de enero', () => {
    for (const d of plan.days) {
      const anki = d.items.filter((i) => i.kind === 'recurrente');
      if (d.mode === 'libre' || d.date > '2027-01-06') { expect(anki).toHaveLength(0); continue; }
      expect(anki, d.date).toHaveLength(1);
      expect(anki[0].end - anki[0].start).toBe(20);
      const lastSlot = d.slots.filter((x) => x.end - x.start >= 20).at(-1)!;
      expect(anki[0].end).toBe(lastSlot.end);
    }
  });
});

describe('candado', () => {
  it('la tarea fijada (Mentoría) se queda donde está', () => {
    const plan = generatePlan(seedState(), TODAY);
    const m = day(plan, '2026-12-20').items.find((i) => i.unitId === 'tarea-mentoria')!;
    expect(m.start).toBe(toMin('12:30'));
    expect(m.pinId).toBeDefined();
  });
  it('una unidad fijada en un día no se mueve al replanificar y lo demás se coloca alrededor', () => {
    const s = roomyState();
    s.pins = [{ id: 'p1', unitId: 'adi-b1', date: '2026-12-21', start: toMin('10:00'), minutes: 90 }];
    const plan = generatePlan(s, TODAY);
    const items = unitItems(plan).filter((i) => i.unitId === 'adi-b1');
    expect(items).toHaveLength(1);
    expect(items[0].date).toBe('2026-12-21');
    const d = day(plan, '2026-12-21').items.filter((i) => i.kind !== 'fijo');
    for (const a of d) for (const b of d) if (a !== b) expect(a.end <= b.start || b.end <= a.start).toBe(true);
  });
});

describe('día torcido', () => {
  it('ese día solo cuentan la unidad de la asignatura del examen más cercano y el Anki', () => {
    const s = setCrooked(seedState(), TODAY, true);
    const today = generatePlan(s, TODAY).days[0];
    expect(today.mode).toBe('torcido');
    const units = today.items.filter((i) => i.kind === 'unidad');
    expect(new Set(units.map((i) => i.unitId)).size).toBe(1);
    expect(units[0].subjectId).toBe('PSICOPATO');
    expect(today.items.some((i) => i.kind === 'recurrente')).toBe(true);
  });
  it('lo demás se recoloca en los días siguientes', () => {
    const base = generatePlan(roomyState(), TODAY);
    const crooked = generatePlan(setCrooked(roomyState(), TODAY, true), TODAY);
    const ids = new Set(base.days[0].items.filter((i) => i.unitId).map((i) => i.unitId!));
    for (const id of ids) expect(minutesOf(crooked, id)).toBe(minutesOf(base, id));
  });
});

describe('Balance de la Noche: recolocación de lo no hecho', () => {
  it('lo no hecho vuelve a colocarse desde mañana', () => {
    const s = seedState();
    const plan = generatePlan(s, TODAY);
    const today = plan.days[0];
    const first = today.items.find((i) => i.kind === 'unidad')!;
    const after = closeDay(s, today, [], 0);
    const plan2 = generatePlan(after, TODAY);
    expect(plan2.from).toBe('2026-12-19');
    for (const i of today.items.filter((x) => x.kind === 'unidad')) expect(minutesOf(plan2, i.unitId!)).toBeGreaterThan(0);
    expect(unitItems(plan2).find((i) => i.subjectId === first.subjectId)!.unitId).toBe(first.unitId);
  });
  it('lo hecho se descuenta y lo hecho a medias deja el resto pendiente', () => {
    const s = roomyState();
    const plan = generatePlan(s, TODAY);
    const [a, b] = plan.days[0].items.filter((i) => i.kind === 'unidad' && i.finishesUnit);
    const after = closeDay(s, plan.days[0], [
      { key: a.key, doneMinutes: a.end - a.start },
      { key: b.key, doneMinutes: 20 },
    ], 100);
    const plan2 = generatePlan(after, TODAY);
    expect(minutesOf(plan2, a.unitId!)).toBe(0);
    const ub = after.units.find((u) => u.id === b.unitId)!;
    expect(ub.doneMinutes).toBe(20);
    expect(minutesOf(plan2, ub.id)).toBe(unitRemaining(ub));
    expect(after.logs[TODAY].studiedMinutes).toBe(100);
  });
  it('reabrir el día deshace el balance', () => {
    const s = roomyState();
    const plan = generatePlan(s, TODAY);
    const it0 = plan.days[0].items.find((i) => i.kind === 'unidad')!;
    const reopened = reopenDay(closeDay(s, plan.days[0], [{ key: it0.key, doneMinutes: 30 }], 30), TODAY);
    expect(reopened.units.find((u) => u.id === it0.unitId)!.doneMinutes).toBe(0);
    expect(generatePlan(reopened, TODAY).from).toBe(TODAY);
  });
});

describe('aviso de que no cabe', () => {
  it('avisa de los minutos que faltan por asignatura y propone recortar primero lo opcional', () => {
    const s = seedState();
    s.schedule = s.schedule.filter((b) => b.kind === 'fijo' || b.weekday >= 5);
    const plan = generatePlan(s, TODAY);
    expect(plan.stats.some((x) => x.missingMinutes > 0)).toBe(true);
    expect(plan.cutSuggestions[0].unitId).toBe('psf-carlson');
    expect(plan.cutSuggestions.slice(1).every((c) => c.unitId.startsWith('psm-dos2'))).toBe(true);
  });
  it('con huecos de sobra no hay aviso', () => {
    const plan = generatePlan(roomyState(), TODAY);
    expect(plan.stats.every((x) => x.missingMinutes === 0)).toBe(true);
    expect(plan.cutSuggestions).toHaveLength(0);
  });
});

describe('replanificar en el momento con lo marcado hoy', () => {
  const firstToday = (s: AppState) => day(generatePlan(s, TODAY), TODAY).items.find((i) => i.kind === 'unidad')!;
  const mark = (s: AppState, i: PlanItem, c: AppState['checks'][string][string], at?: number): AppState => ({
    ...s,
    checks: { ...s.checks, [TODAY]: { ...(s.checks[TODAY] ?? {}), [i.key]: { ...c, minutes: i.end - i.start, unitId: i.unitId, start: i.start } } },
    replanAt: at == null ? s.replanAt : { ...(s.replanAt ?? {}), [TODAY]: at },
  });

  it('«No hecha» vuelve a poner la unidad, no en ese hueco, y lo que depende de ella va detrás', () => {
    const s = roomyState();
    const a = firstToday(s);
    const s2 = mark(s, a, { status: 'no' }, a.end);
    const p = generatePlan(s2, TODAY);
    const again = unitItems(p).find((i) => i.unitId === a.unitId)!;
    expect(again.date === TODAY ? again.start >= a.end : true).toBe(true);
    expect(again.key).not.toBe(a.key);
    for (const u of s.units.filter((x) => x.dependsOn.includes(a.unitId!))) {
      const st = firstStart(p, u.id);
      if (st) expect(st >= pos(again, again.start)).toBe(true);
    }
  });

  it('«A medias» deja fijo lo hecho y vuelve a colocar solo lo que falta', () => {
    const s = roomyState();
    const a = firstToday(s);
    const len = a.end - a.start;
    const s2 = mark(s, a, { status: 'medias', missing: 20 }, a.end);
    const p = generatePlan(s2, TODAY);
    const done = day(p, TODAY).items.find((i) => i.key === a.key)!;
    expect(done.virtual).toBe(true);
    expect(done.end - done.start).toBe(len - 20);
    const total = s.units.find((u) => u.id === a.unitId)!.minutes;
    expect(minutesOf(p, a.unitId!)).toBe(total);
  });

  it('«Hecha» no cambia el plan', () => {
    const s = roomyState();
    const a = firstToday(s);
    const before = unitItems(generatePlan(s, TODAY)).map((i) => `${i.date} ${i.start} ${i.unitId}`);
    const after = unitItems(generatePlan(mark(s, a, { status: 'hecha' }), TODAY)).map((i) => `${i.date} ${i.start} ${i.unitId}`);
    expect(after).toEqual(before);
  });

  it('tras replanificar no se coloca nada antes de esa hora y lo no marcado vuelve a la lista', () => {
    const s = { ...roomyState(), replanAt: { [TODAY]: toMin('17:00') } };
    const today = day(generatePlan(s, TODAY), TODAY).items.filter((i) => i.kind === 'unidad');
    for (const i of today) expect(i.start).toBeGreaterThanOrEqual(toMin('17:00'));
  });

  it('al cerrar el balance cuenta lo hecho una sola vez', () => {
    const s = roomyState();
    const a = firstToday(s);
    const s2 = mark(s, a, { status: 'medias', missing: 20 }, a.end);
    const d = day(generatePlan(s2, TODAY), TODAY);
    const v = d.items.find((i) => i.key === a.key)!;
    const closed = closeDay(s2, d, [{ key: v.key, doneMinutes: v.end - v.start }], 60);
    expect(closed.units.find((u) => u.id === a.unitId)!.doneMinutes).toBe(a.end - a.start - 20);
  });
});
