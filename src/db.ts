// Copia local en el navegador (IndexedDB) con Dexie. Se guarda el estado completo como un documento.
// Dentro de Claude, la fuente de verdad es la base de datos del artifact (ver cloud.ts) y esto es solo caché.
import Dexie, { type Table } from 'dexie';
import type { AppState } from './planner/types';
import { seedState } from './planner/seed';

interface Row { key: string; value: unknown }

/** Estado de la sincronización con la nube, guardado junto a la copia local. */
export interface SyncMeta {
  /** Hay cambios locales que todavía no han llegado a la nube. */
  dirty: boolean;
  /** Huella del último documento de la nube que esta copia ha visto (para no pisar cambios ajenos). */
  seen: string | null;
  /** Número de revisión de ese documento. */
  rev: number;
}

class EstudioDB extends Dexie {
  kv!: Table<Row, string>;
  constructor() {
    super('app-estudio');
    this.version(1).stores({ kv: 'key' });
  }
}

export const db = new EstudioDB();

/** La copia local tal cual, o null si en este navegador no hay datos. */
export async function loadLocal(): Promise<AppState | null> {
  try {
    const row = await db.kv.get('state');
    const v = row?.value as AppState | undefined;
    return v?.version === 2 ? normalize(v) : null;
  } catch { return null; }
}

export async function loadState(): Promise<AppState> {
  const local = await loadLocal();
  if (local) return local;
  const s = seedState();
  await saveState(s);
  return s;
}

export async function saveState(s: AppState): Promise<void> {
  try { await db.kv.put({ key: 'state', value: s }); } catch { /* sin IndexedDB: seguimos en memoria */ }
}

export async function loadMeta(): Promise<SyncMeta> {
  try {
    const row = await db.kv.get('sync');
    if (row?.value) return row.value as SyncMeta;
  } catch { /* nada */ }
  return { dirty: false, seen: null, rev: 0 };
}

export async function saveMeta(m: SyncMeta): Promise<void> {
  try { await db.kv.put({ key: 'sync', value: m }); } catch { /* nada */ }
}

/** Guarda una copia de seguridad con nombre dentro del navegador (no se borra sola). */
export async function saveBackup(name: string, s: AppState): Promise<void> {
  try { await db.kv.put({ key: `copia:${name}`, value: { fecha: new Date().toISOString(), state: s } }); } catch { /* nada */ }
}

/** Completa campos que falten (por ejemplo, al importar una copia antigua). */
export function normalize(s: AppState): AppState {
  const seed = seedState();
  return {
    ...seed,
    ...s,
    settings: { ...seed.settings, ...s.settings },
    placeOverrides: s.placeOverrides ?? [],
    pins: s.pins ?? [],
    logs: s.logs ?? {},
    checks: s.checks ?? {},
    weekTests: s.weekTests ?? {},
    replanAt: s.replanAt ?? {},
  };
}
