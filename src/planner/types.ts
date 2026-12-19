import type { ISODate } from './dates';

export type Place = 'casa' | 'fuera';
export type SubjectPlace = Place | 'cualquiera';
export type Phase = 'primera' | 'segunda' | 'repaso' | 'simulacro' | 'resumen' | 'lectura' | 'tarea';
export type WeekSet = 'clase' | 'vacaciones';

export const PHASE_LABEL: Record<Phase, string> = {
  primera: '1.ª vuelta',
  segunda: '2.ª vuelta',
  repaso: 'Repaso',
  simulacro: 'Simulacro',
  resumen: 'Resumen',
  lectura: 'Lectura',
  tarea: 'Tarea',
};

export const PLACE_LABEL: Record<SubjectPlace, string> = { casa: 'Casa', fuera: 'Fuera de casa', cualquiera: 'Cualquiera' };

export interface Subject {
  id: string;
  name: string;
  short: string;
  color: string;
  professor: string;
  examDate: ISODate;
  /** 'HH:MM' */
  examTime: string;
  /** Sitio por defecto de sus unidades (si la unidad no dice otro) */
  place: SubjectPlace;
  material: string;
}

export interface Unit {
  id: string;
  /** '' = tarea suelta sin asignatura de examen (solo se planifica si está fijada con candado) */
  subjectId: string;
  title: string;
  /** Duración estimada total, en minutos */
  minutes: number;
  phase: Phase;
  /** Orden en la lista de su asignatura: se respeta como prioridad */
  order: number;
  /** Ids de unidades que tienen que estar planificadas antes (despuesDe) */
  dependsOn: string[];
  /** Restricción de sitio de la unidad. Si falta, se usa el sitio de la asignatura. */
  place?: Place;
  optional: boolean;
  /** Orden de recorte si no cabe todo (1 = lo primero que se recorta; 0 = no se propone) */
  cutRank: number;
  /** Recortada: no se planifica */
  cut: boolean;
  /** Minutos ya hechos */
  doneMinutes: number;
}

export interface ScheduleBlock {
  id: string;
  /** 0 = lunes … 6 = domingo */
  weekday: number;
  start: string;
  end: string;
  kind: 'fijo' | 'estudio';
  label: string;
  /** Semanas en las que vale: con clase, vacaciones o ambas */
  sets: WeekSet[];
  /** Activo solo entre estas fechas (opcional) */
  from?: ISODate;
  until?: ISODate;
  /** Solo para huecos de estudio */
  place?: Place;
  /** Sitio concreto (biblioteca, casa de mi hermana…) */
  placeName?: string;
  note?: string;
}

export interface DayException {
  date: ISODate;
  /** libre: sin estudio. manana: solo los huecos que empiezan antes de `until` (14:00) */
  type: 'libre' | 'manana';
  until?: string;
  note?: string;
}

export interface Period {
  from: ISODate;
  to: ISODate;
  set: WeekSet;
  label: string;
}

/** Cambia el sitio de los huecos de estudio entre dos fechas (p. ej., casa de mi hermano). */
export interface PlaceOverride {
  id: string;
  from: ISODate;
  to: ISODate;
  place: Place;
  placeName: string;
  /** A qué huecos afecta: todos, los de mañana (empiezan antes de las 14:00) o los de tarde */
  scope: 'todos' | 'manana' | 'tarde';
}

export interface RecurringTask {
  id: string;
  title: string;
  minutes: number;
  from: ISODate;
  until: ISODate;
  except: ISODate[];
}

/** Trozo fijado con candado: el replanificador no lo mueve. */
export interface Pin {
  id: string;
  unitId: string;
  date: ISODate;
  /** minutos desde medianoche */
  start: number;
  minutes: number;
  /** Solo para trozos que la app crea sola a partir de lo marcado hoy (no se guardan): clave del bloque original */
  key?: string;
  virtual?: boolean;
}

export interface Settings {
  /** Trozo mínimo al partir una unidad */
  minChunk: number;
  weeklyMinHours: number;
  /** Tope del día torcido para la unidad de la asignatura más cercana */
  crookedMinutes: number;
  /** Tope de repaso ligero la víspera del examen */
  eveMaxMinutes: number;
  /** true: la víspera solo hay repaso de esa asignatura. false: el hueco sobrante se usa para otras asignaturas */
  eveExclusive: boolean;
  /** Orden de preferencia de asignaturas en los huecos de casa */
  homeOrder: string[];
  /** Hora a partir de la cual no cuentan los huecos en los días «solo mañana» */
  morningUntil: string;
}

export type CheckStatus = 'hecha' | 'medias' | 'no';
export interface Check {
  status: CheckStatus;
  /** minutos que faltan (A medias) */
  missing?: number;
  /** Duración completa del bloque cuando se marcó, su unidad y su hora (para replanificar en el momento) */
  minutes?: number;
  unitId?: string;
  start?: number;
}

export interface DayLogItem {
  key: string;
  unitId?: string;
  subjectId?: string;
  title: string;
  plannedMinutes: number;
  doneMinutes: number;
}

export interface DayLog {
  date: ISODate;
  crooked: boolean;
  closed: boolean;
  plannedMinutes: number;
  studiedMinutes: number;
  note: string;
  items: DayLogItem[];
}

export interface AppState {
  version: 2;
  subjects: Subject[];
  units: Unit[];
  schedule: ScheduleBlock[];
  periods: Period[];
  exceptions: DayException[];
  placeOverrides: PlaceOverride[];
  recurring: RecurringTask[];
  pins: Pin[];
  settings: Settings;
  logs: Record<ISODate, DayLog>;
  checks: Record<ISODate, Record<string, Check>>;
  weekTests: Record<ISODate, string>;
  /** Minuto del día desde el que se ha replanificado hoy (al marcar «No hecha»/«A medias» o pulsar «Replanificar») */
  replanAt?: Record<ISODate, number>;
}

// ---- Salida del planificador ----

export type PlanItemKind = 'unidad' | 'recurrente' | 'repaso-ligero' | 'examen' | 'fijo';

export interface PlanItem {
  key: string;
  date: ISODate;
  start: number;
  end: number;
  kind: PlanItemKind;
  title: string;
  place?: Place;
  placeName?: string;
  subjectId?: string;
  unitId?: string;
  /** Con este trozo la unidad queda terminada */
  finishesUnit?: boolean;
  /** Número de parte si la unidad va en varios trozos */
  part?: number;
  /** Fijada con candado */
  pinId?: string;
  /** Trozo ya hecho hoy (marcado Hecha o A medias): dura lo que se hizo */
  virtual?: boolean;
}

export type DayMode = 'normal' | 'libre' | 'manana' | 'vispera' | 'examen' | 'torcido';

export interface StudySlot { start: number; end: number; place: Place; placeName?: string }

export interface PlanDay {
  date: ISODate;
  mode: DayMode;
  set: WeekSet;
  exams: string[];
  /** Asignatura cuya víspera es este día */
  eveOf?: string;
  /** Huecos de estudio del día (ya sin bloques fijos) */
  slots: StudySlot[];
  items: PlanItem[];
  freeMinutes: number;
}

export interface SubjectStat {
  subjectId: string;
  /** Minutos obligatorios pendientes */
  pendingMinutes: number;
  /** Minutos de hueco útil (en sus sitios) desde el inicio del plan hasta la antevíspera */
  availableMinutes: number;
  /** Minutos obligatorios que no caben */
  missingMinutes: number;
  missingOptionalMinutes: number;
}

export interface CutSuggestion { unitId: string; minutes: number; reason: string }

export interface Plan {
  from: ISODate;
  to: ISODate;
  days: PlanDay[];
  stats: SubjectStat[];
  cutSuggestions: CutSuggestion[];
}
