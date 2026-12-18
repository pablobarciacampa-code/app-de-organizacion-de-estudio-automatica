// Datos de partida (apartado 6 del encargo) y semana tipo (apartado 5).
// Todo esto se puede cambiar después en Configuración.
import data from './seedData.json';
import type { AppState, Phase, ScheduleBlock, Subject, SubjectPlace, Unit, WeekSet } from './types';

const PHASES: Record<string, Phase> = {
  '1.ª vuelta': 'primera', '2.ª vuelta': 'segunda', repaso: 'repaso', simulacro: 'simulacro', resumen: 'resumen', lectura: 'lectura',
};

const COLORS: Record<string, string> = {
  PSICOPATO: '#257de0', FARMA: '#f47230', PSICOMETRIA: '#00b894', ADICTIVAS: '#f2a600',
};
const SHORT: Record<string, string> = {
  PSICOPATO: 'Psicopatología', FARMA: 'Psicofarmacología', PSICOMETRIA: 'Psicometría', ADICTIVAS: 'Adictivas',
};

/** Orden de recorte de la 2.ª pasada del dossier (1 = lo primero que se recorta). Supuesto: ver SUPUESTOS.md */
const CUT_RANK: Record<string, number> = {
  'psm-dos2-22-32': 1, 'psm-dos2-6-9': 2, 'psm-dos2-1-5': 3, 'psm-dos2-10-21': 4,
};

interface RawUnit { id: string; asignatura: string; titulo: string; min: number; fase: string; despuesDe?: string[]; sitio?: string; opcional?: boolean }

export function seedSubjects(): Subject[] {
  return data.asignaturas.map((a) => {
    const [date, time] = a.examen.split('T');
    return {
      id: a.id, name: a.nombre, short: SHORT[a.id] ?? a.nombre, color: COLORS[a.id] ?? '#555', professor: '',
      examDate: date, examTime: time, place: a.sitio as SubjectPlace, material: a.material,
    };
  });
}

export function seedUnits(): Unit[] {
  const units: Unit[] = (data.unidades as RawUnit[]).map((u, i) => ({
    id: u.id, subjectId: u.asignatura, title: u.titulo, minutes: u.min, phase: PHASES[u.fase] ?? 'primera',
    order: i + 1, dependsOn: u.despuesDe ?? [], place: (u.sitio as 'casa' | 'fuera' | undefined) || undefined,
    optional: !!u.opcional, cutRank: CUT_RANK[u.id] ?? 0, cut: false, doneMinutes: 0,
  }));
  units.push({
    id: 'tarea-mentoria', subjectId: '', title: 'Mentoría, tarea 3 (plan estratégico)', minutes: 60, phase: 'tarea',
    order: units.length + 1, dependsOn: [], optional: false, cutRank: 0, cut: false, doneMinutes: 0,
  });
  return units;
}

let n = 0;
const ALL: WeekSet[] = ['clase', 'vacaciones'];
const L = 0, M = 1, X = 2, J = 3, V = 4, S = 5, D = 6;

function fijo(days: number[], start: string, end: string, label: string, extra: Partial<ScheduleBlock> = {}): ScheduleBlock[] {
  return days.map((weekday) => ({ id: `f${++n}`, weekday, start, end, kind: 'fijo', label, sets: ALL, ...extra }));
}
function hueco(set: WeekSet, days: number[], start: string, end: string, place: 'casa' | 'fuera', placeName?: string): ScheduleBlock[] {
  return days.map((weekday) => ({
    id: `e${++n}`, weekday, start, end, kind: 'estudio', label: 'Estudio', sets: [set], place, placeName,
  }));
}

export function seedSchedule(): ScheduleBlock[] {
  n = 0;
  return [
    // ---- Bloques fijos (todas las semanas) ----
    ...fijo([L, M, X, J, V, S], '07:30', '07:50', 'Oración personal'),
    ...fijo([D], '08:30', '08:50', 'Oración personal'),
    ...fijo([L, M, J], '07:55', '08:30', 'Misa', { placeName: 'Moncada' }),
    ...fijo([X, V], '07:55', '08:30', 'Misa', { placeName: 'Moncada', note: 'Puede ser a las 08:50 en el Colegio Cumbres' }),
    ...fijo([S], '08:30', '09:15', 'Misa', { placeName: 'Alfara' }),
    ...fijo([D], '20:30', '21:15', 'Misa'),
    ...fijo([L, M, X, J, V], '08:35', '09:00', 'Lectura espiritual'),
    ...fijo([S], '09:20', '09:45', 'Lectura espiritual'),
    ...fijo([D], '09:00', '09:25', 'Lectura espiritual'),
    ...fijo([L, M, X, J, V, S, D], '22:35', '22:55', 'Rosario'),
    ...fijo([L, M, X, J, V, S, D], '23:00', '24:00', 'Lectura personal'),
    ...fijo([L], '21:30', '22:30', 'Prácticas de fútbol'),
    ...fijo([X], '20:30', '22:30', 'Prácticas de fútbol'),
    ...fijo([J], '21:15', '22:30', 'Prácticas de fútbol'),
    ...fijo([L], '17:30', '19:00', 'Clase particular'),
    ...fijo([M], '17:30', '18:30', 'Clase particular'),
    ...fijo([X], '15:00', '16:00', 'Clase particular'),
    ...fijo([X], '18:00', '19:30', 'Clase particular'),
    ...fijo([J], '18:00', '19:00', 'Clase particular'),
    ...fijo([V], '18:30', '19:30', 'Clase particular'),
    ...fijo([X, V], '16:30', '17:30', 'Gimnasio'),
    ...fijo([L], '15:00', '16:45', 'Clase en la universidad', { sets: ['clase'], until: '2026-12-22' }),
    ...fijo([M], '12:30', '14:15', 'Clase en la universidad', { sets: ['clase'], until: '2026-12-22' }),
    ...fijo([V], '10:45', '14:15', 'Clase en la universidad', { sets: ['clase'], until: '2026-12-22' }),

    // ---- Huecos de estudio, semana con clase ----
    ...hueco('clase', [L], '09:25', '12:20', 'casa'),
    ...hueco('clase', [L], '19:15', '20:45', 'fuera', 'Casa de mi hermana'),
    ...hueco('clase', [M], '09:45', '12:15', 'casa'),
    ...hueco('clase', [M], '14:35', '15:15', 'fuera', 'Biblioteca de la UCV'),
    ...hueco('clase', [M], '16:15', '17:15', 'fuera', 'Burjassot'),
    ...hueco('clase', [M], '19:00', '20:30', 'casa'),
    ...hueco('clase', [X], '10:55', '12:45', 'casa'),
    ...hueco('clase', [J], '09:30', '10:45', 'fuera', 'Biblioteca de Moncada'),
    ...hueco('clase', [J], '11:45', '13:30', 'fuera', 'Biblioteca de Moncada'),
    ...hueco('clase', [J], '15:30', '17:30', 'casa'),
    ...hueco('clase', [V], '10:05', '10:45', 'fuera', 'Burjassot'),
    ...hueco('clase', [V], '15:15', '16:05', 'fuera', 'Casa de mi madre'),
    ...hueco('clase', [V], '20:00', '21:00', 'casa'),
    ...hueco('clase', [S], '11:00', '13:30', 'casa'),
    ...hueco('clase', [S], '16:00', '18:30', 'casa'),
    ...hueco('clase', [D], '09:30', '13:30', 'casa'),
    ...hueco('clase', [D], '16:00', '17:30', 'casa'),

    // ---- Huecos de estudio, vacaciones y enero ----
    ...hueco('vacaciones', [L, X, V], '09:30', '13:30', 'casa'),
    ...hueco('vacaciones', [M, J], '09:30', '13:30', 'fuera', 'Biblioteca de Moncada'),
    ...hueco('vacaciones', [L, M, X, J, V], '16:00', '18:30', 'casa'),
    ...hueco('vacaciones', [S], '11:00', '13:30', 'casa'),
    ...hueco('vacaciones', [S], '16:00', '18:30', 'casa'),
    ...hueco('vacaciones', [D], '09:30', '13:30', 'casa'),
  ];
}

export function seedState(): AppState {
  const r = data.recurrentes[0];
  return {
    version: 2,
    subjects: seedSubjects(),
    units: seedUnits(),
    schedule: seedSchedule(),
    periods: [
      { from: data.diasEspeciales.vacacionesSinClase.desde, to: '2027-01-18', set: 'vacaciones', label: 'Vacaciones y enero hasta el último examen' },
    ],
    exceptions: [
      ...data.diasEspeciales.libres.map((date) => ({ date, type: 'libre' as const, note: 'Día libre' })),
      ...data.diasEspeciales.soloManana.map((date) => ({ date, type: 'manana' as const, until: '14:00', note: 'Solo mañana' })),
    ],
    placeOverrides: [
      { id: 'hermano', from: '2026-12-26', to: '2026-12-31', place: 'fuera', placeName: 'Casa de mi hermano', scope: 'manana' },
      { id: 'hermana', from: '2027-01-02', to: '2027-01-04', place: 'fuera', placeName: 'Casa de mi hermana', scope: 'manana' },
    ],
    recurring: [{ id: 'anki', title: r.titulo, minutes: r.min, from: '2026-12-01', until: r.hasta, except: r.excepto }],
    pins: [{ id: 'pin-mentoria', unitId: 'tarea-mentoria', date: '2026-12-20', start: 12 * 60 + 30, minutes: 60 }],
    settings: {
      minChunk: 20, weeklyMinHours: 8, crookedMinutes: 120, eveMaxMinutes: 120, eveExclusive: true,
      homeOrder: ['PSICOMETRIA', 'PSICOPATO'], morningUntil: '14:00',
    },
    logs: {},
    checks: {},
    weekTests: {},
  };
}
